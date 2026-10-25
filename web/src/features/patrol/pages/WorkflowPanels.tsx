import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AlertCircle, Check, ChevronDown, ChevronRight, CircleDashed, LoaderCircle, Plus, RefreshCw, Radio, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { Language } from '../../../types';
import { useAppDialog } from '../../../components/ui/AppDialogProvider';
import { workflowApi, StepTypeAction, StepTypeCatalogItem, WorkflowBinding, WorkflowDefinition, WorkflowLibraryVersion, WorkflowRun, WorkflowStep, WorkflowStepWrite, WorkflowTask, WorkflowTaskWrite, WorkflowWrite } from '../../../services/workflowApi';
import { EndpointView, ZoneView, mappingApi } from '../../../services/mappingApi';

type Props = { lang: Language; houseId?: number; isOwner?: boolean };
const viOf = (lang: Language) => lang === 'vi';
function useNotice() { const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null); const act = async (fn: () => Promise<unknown>, success: string) => { try { await fn(); setNotice({ ok: true, text: success }); return true; } catch (e) { setNotice({ ok: false, text: e instanceof Error ? e.message : 'Có lỗi xảy ra.' }); return false; } }; return { notice, setNotice, act }; }
function Notice({ value }: { value: { ok: boolean; text: string } | null }) { return value ? <div role="status" className={`mb-4 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${value.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'}`}><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{value.text}</div> : null; }
const primary = 'inline-flex items-center justify-center gap-2 rounded-lg bg-sky-700 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50';
const secondary = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50';
const field = 'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100';
function pageItems<T>(page: { items?: T[]; content?: T[] } | null) { return page?.items || page?.content || []; }
function parameterDefinitions(version?: WorkflowLibraryVersion) { return version?.definitionDocument?.parameters || {}; }
function parameterValues(definitions: Record<string, string>, endpoints: EndpointView[], zones: ZoneView[], existing: Record<string, unknown> = {}) { return Object.fromEntries(Object.entries(definitions).map(([key, type]) => [key, existing[key] ?? (type === 'ENDPOINT_KEY' ? endpoints[0]?.endpointKey || '' : type === 'ZONE_KEY' ? zones[0]?.zoneKey || '' : type === 'BOOLEAN' ? false : type === 'INTEGER' || type === 'NUMBER' ? 0 : '')])); }
const emptyWorkflow: WorkflowWrite = { name: '', description: '', workflowType: 'PATROL', template: false, variableContract: {} };
type StepEditorDraft = { taskId: number; stepId?: number; name: string; description: string; action: 'MOVE_TO_POINT' | 'PATROL_ZONE' | 'DOCK'; endpointKey: string; zoneKey: string; pathPattern: 'ZIGZAG' | 'WALL_FOLLOWING'; coverageRequired: number; maxSpeed: number; timeoutSeconds: number };
const newStepDraft = (taskId: number, endpointKey = ''): StepEditorDraft => ({ taskId, name: '', description: '', action: 'MOVE_TO_POINT', endpointKey, zoneKey: '', pathPattern: 'ZIGZAG', coverageRequired: 80, maxSpeed: 0.15, timeoutSeconds: 120 });
function describeStep(step: WorkflowDefinition['tasks'][number]['steps'][number], endpoints: EndpointView[], zones: ZoneView[], vi: boolean) {
  const c = step.staticConfig || {};
  const key = String(c.endpointKey || c.endpoint_id || c.dockEndpointKey || c.dock_endpoint_id || c.zoneKey || c.zone_id || '');
  const target = endpoints.find(item => item.endpointKey === key)?.name || zones.find(item => item.zoneKey === key)?.name || key;
  const maxSpeed = c.maxSpeed ?? c.max_speed;
  const speed = maxSpeed == null ? '' : ` · ${vi ? 'Tối đa' : 'Max'} ${String(maxSpeed)} m/s`;
  if (step.action === 'PATROL_ZONE') return `${target || (vi ? 'Chưa chọn Zone' : 'No zone selected')} · ${String(c.pathPattern || c.path_pattern || 'ZIGZAG')} · ${String(c.coverageRequired ?? c.coverage_required ?? 80)}%${speed}`;
  if (step.action === 'MOVE_TO_POINT' || step.action === 'DOCK') return `${target || (vi ? 'Chưa chọn điểm' : 'No destination')}${speed}`;
  if (step.action === 'READ_ENVIRONMENT') return `${vi ? 'Cảm biến' : 'Sensors'}: ${Array.isArray(c.sensors) ? c.sensors.join(', ') : '—'} · ${String(c.durationSeconds ?? c.duration_seconds ?? 5)}s`;
  if (step.action === 'CHECK_IF') return `${vi ? 'Điều kiện' : 'Condition'}: ${String(c.leftOperand || c.left_operand || '—')} ${String(c.operator || '')} ${String(c.rightOperand ?? c.right_operand ?? '')}`;
  if (step.action === 'ANALYZE_VISION') return `${vi ? 'Phân tích' : 'Analysis'}: ${String(c.mode || '—')}`;
  if (step.action === 'CAPTURE_MEDIA') return `${vi ? 'Chế độ ghi hình' : 'Capture mode'}: ${String(c.mode || '—')}`;
  if (step.action === 'PLAY_AUDIO') return `${vi ? 'Âm thanh' : 'Audio'}: ${String(c.mode || '—')}`;
  if (step.action === 'PUSH_ALERT') return `${String(c.severity || 'INFO')} · ${String(c.message || c.alertType || c.alert_type || (vi ? 'Chưa có nội dung' : 'No message'))}`;
  if (step.action === 'LOG_EVENT') return `${vi ? 'Sự kiện' : 'Event'}: ${String(c.eventType || c.event_type || '—')}`;
  return step.description || step.action;
}
const actionNames: Record<string,string> = { MOVE_TO_POINT: 'Đi đến điểm', PATROL_ZONE: 'Tuần tra khu vực', DOCK: 'Đi về vị trí đỗ' };

export const WorkflowDefinitionsPanel: React.FC<Props> = ({ lang, houseId, isOwner }) => {
  const vi = viOf(lang); const { notice, setNotice, act } = useNotice();
  const { confirm, prompt } = useAppDialog();
  const [items, setItems] = useState<WorkflowDefinition[]>([]); const [selected, setSelected] = useState<WorkflowDefinition | null>(null); const [loading, setLoading] = useState(false); const [form, setForm] = useState<WorkflowWrite>(emptyWorkflow); const [showForm, setShowForm] = useState(false); const [savingWorkflow, setSavingWorkflow] = useState(false); const [capabilities, setCapabilities] = useState<Record<string, unknown> | null>(null); const [validation, setValidation] = useState<{ valid: boolean; issues: Array<{ path: string; code: string; message: string }> | null } | null>(null);
  const selectedIdRef = useRef<number | null>(null); const selectionVersionRef = useRef(0); const refreshVersionRef = useRef(0); const saveWorkflowInFlightRef = useRef(false); const createSampleInFlightRef = useRef(false);
  const reorderInFlightRef = useRef(false); const [pendingReorder, setPendingReorder] = useState<string | null>(null);
  const [endpoints, setEndpoints] = useState<EndpointView[]>([]); const [zones, setZones] = useState<ZoneView[]>([]); const [resourceNotice, setResourceNotice] = useState(''); const [stepDraft, setStepDraft] = useState<StepEditorDraft | null>(null); const [savingStep, setSavingStep] = useState(false);
  const [stepTypes, setStepTypes] = useState<StepTypeCatalogItem[]>([]); const [navigateStepType, setNavigateStepType] = useState<StepTypeCatalogItem | null>(null); const [stepCatalogLoading, setStepCatalogLoading] = useState(true); const [stepCatalogError, setStepCatalogError] = useState('');
  const selectWorkflow = useCallback(async (workflow: WorkflowDefinition) => {
    const selectionVersion = ++selectionVersionRef.current;
    selectedIdRef.current = workflow.workflowId;
    setSelected(workflow);
    setValidation(null);
    if (!houseId) return;
    try {
      const detail = await workflowApi.get(houseId, workflow.workflowId);
      if (selectionVersionRef.current === selectionVersion && selectedIdRef.current === workflow.workflowId) setSelected(detail);
    } catch (e) {
      if (selectionVersionRef.current === selectionVersion) setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load workflow details.' });
    }
  }, [houseId, setNotice]);
  const startNewWorkflow = () => { ++selectionVersionRef.current; selectedIdRef.current = null; setSelected(null); setValidation(null); setForm(emptyWorkflow); setShowForm(true); };
  const refresh = useCallback(async (prefer?: number) => {
    if (!houseId) return;
    const requestVersion = ++refreshVersionRef.current;
    const selectionVersion = selectionVersionRef.current;
    setLoading(true);
    try {
      const page = await workflowApi.list(houseId, 0, 100);
      if (refreshVersionRef.current !== requestVersion) return;
      const rows = pageItems(page);
      setItems(rows);
      // A refresh must not override a click made while its request was in flight.
      if (selectionVersionRef.current !== selectionVersion) return;
      const id = prefer ?? selectedIdRef.current;
      const match = id ? rows.find(w => w.workflowId === id) : rows[0];
      if (!match) {
        selectedIdRef.current = null;
        setSelected(null);
        return;
      }
      selectedIdRef.current = match.workflowId;
      const detail = await workflowApi.get(houseId, match.workflowId);
      if (refreshVersionRef.current === requestVersion && selectionVersionRef.current === selectionVersion && selectedIdRef.current === match.workflowId) setSelected(detail);
    } catch (e) {
      if (refreshVersionRef.current === requestVersion) setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load workflows.' });
    } finally {
      if (refreshVersionRef.current === requestVersion) setLoading(false);
    }
  }, [houseId, setNotice]);
  useEffect(() => {
    let current = true;
    void refresh();
    workflowApi.capabilities().then(value => { if (current) setCapabilities(value); }).catch(() => { if (current) setCapabilities(null); });
    return () => { current = false; refreshVersionRef.current += 1; };
  }, [refresh]);
  const loadStepCatalog = useCallback(async () => {
    setStepCatalogLoading(true);
    setStepCatalogError('');
    try {
      const catalog = await workflowApi.stepTypes();
      setStepTypes(catalog);
      const navigation = catalog.find(item => item.stepType === 'NAVIGATE');
      if (!navigation) throw new Error(vi ? 'BE chưa khai báo loại bước NAVIGATE.' : 'The backend does not provide the NAVIGATE step type.');
      setNavigateStepType(await workflowApi.stepType(navigation.stepType));
    } catch (error) {
      setStepCatalogError(error instanceof Error ? error.message : (vi ? 'Không tải được danh mục loại bước từ BE.' : 'Could not load step types from the backend.'));
    } finally { setStepCatalogLoading(false); }
  }, [vi]);
  useEffect(() => { void loadStepCatalog(); }, [loadStepCatalog]);
  useEffect(() => {
    if (!houseId) { setEndpoints([]); setZones([]); return; }
    let current = true;
    mappingApi.getMap(houseId).then(async map => {
      const [nextEndpoints, nextZones] = await Promise.all([mappingApi.listEndpoints(map.mapId), mappingApi.listZones(map.mapId)]);
      if (!current) return;
      setEndpoints(nextEndpoints.filter(item => item.endpointKey)); setZones(nextZones.filter(item => item.zoneKey)); setResourceNotice('');
    }).catch(error => { if (current) setResourceNotice(error instanceof Error ? error.message : (vi ? 'Không tải được điểm đến trên bản đồ.' : 'Could not load map destinations.')); });
    return () => { current = false; };
  }, [houseId, vi]);
  const editable = isOwner && selected?.status === 'DRAFT';
  const navigateCapability = capabilities?.navigate as { actions?: string[]; pathPatterns?: string[]; maxSpeedMps?: number } | undefined;
  const navigationActions = (navigateStepType?.actions || []).filter(action => action.action in actionNames);
  const actionCatalog = Array.isArray(capabilities?.actions) ? capabilities.actions as Array<{ type?: string; action?: string; executable?: boolean }> : [];
  const executableNavigation = actionCatalog.filter(item => item.type === 'NAVIGATE' && item.executable).map(item => item.action);
  const maxSpeedLimit = navigateCapability?.maxSpeedMps || 0.2;
  const saveWorkflow = async () => {
    if (!houseId || !form.name.trim() || saveWorkflowInFlightRef.current) return;
    saveWorkflowInFlightRef.current = true;
    setSavingWorkflow(true);
    try {
      const ok = selected
        ? await act(() => workflowApi.update(houseId, selected.workflowId, form), vi ? 'Đã lưu thông tin workflow.' : 'Workflow details saved.')
        : await act(() => workflowApi.create(houseId, form), vi ? 'Đã tạo workflow nháp.' : 'Draft workflow created.');
      if (ok) { setShowForm(false); await refresh(); }
    } finally {
      saveWorkflowInFlightRef.current = false;
      setSavingWorkflow(false);
    }
  };
  const createSample = async () => {
    if (!houseId || !isOwner || createSampleInFlightRef.current) return;
    createSampleInFlightRef.current = true;
    const selectionAtStart = selectionVersionRef.current;
    setLoading(true); setNotice(null);
    let workflowId: number | null = null; const createdTaskIds: number[] = [];
    try {
      const existingSample = items.find(item => item.name.startsWith('Flow 1 —'));
      if (existingSample) {
        selectedIdRef.current = existingSample.workflowId;
        setNotice({ ok: true, text: vi ? 'Bản nháp Flow 1 đã có sẵn trong nhà này; đã mở bản hiện có để tránh tạo bản trùng.' : 'The Flow 1 draft already exists for this house; reopened it instead of creating a duplicate.' });
        await refresh(existingSample.workflowId);
        return;
      }
      let sampleZoneKey = 'ZONE_TO_CONFIGURE';
      try {
        const map = await mappingApi.getMap(houseId);
        const availableZones = await mappingApi.listZones(map.mapId);
        sampleZoneKey = availableZones[0]?.zoneKey || sampleZoneKey;
      } catch { /* Keep the explicit placeholder when the house has no accessible map yet. */ }
      const zoneSetupNote = sampleZoneKey === 'ZONE_TO_CONFIGURE'
        ? (vi ? 'Chưa có zone trên bản đồ; cần thay ZONE_TO_CONFIGURE bằng zone thật.' : 'No map zone is available; replace ZONE_TO_CONFIGURE with a real zone.')
        : (vi ? `Mẫu đang tham chiếu zone ${sampleZoneKey}.` : `The sample references zone ${sampleZoneKey}.`);
      const workflow = await workflowApi.create(houseId, {
        name: vi ? 'Flow 1 — Tuần tra an ninh & cháy (mẫu UI)' : 'Flow 1 — Full House Security & Fire Patrol (UI sample)',
        description: vi
          ? `Bản nháp UI theo Flow 1 trong mẫu BE: tuần tra Zone, đọc cảm biến, kiểm tra cháy/người lạ và ghi cảnh báo. ${zoneSetupNote} Seed BE vẫn là DRAFT vì runtime chưa hỗ trợ luồng nhánh/lặp; workflow này chưa thể kích hoạt hoặc gửi lệnh robot.`
          : `UI draft based on the BE Flow 1 sample: patrol zones, read sensors, check for fire/unknown people, and log alerts. ${zoneSetupNote} The BE seed remains DRAFT because branching/loops are not supported by the runtime; this workflow cannot be activated or command a robot.`,
        workflowType: 'SECURITY_FIRE_PATROL', template: false, variableContract: { patrolZone: sampleZoneKey }
      });
      workflowId = workflow.workflowId;
      const sampleTasks = [
        {
          name: vi ? 'Tuần tra từng khu vực' : 'Patrol each zone', taskType: 'PATROL',
          description: vi ? 'Di chuyển tuần tra theo mẫu zigzag trong từng Zone.' : 'Navigate a zigzag patrol path in each zone.',
          steps: [{ name: vi ? 'Tuần tra Zone' : 'Patrol zone', stepType: 'NAVIGATE', action: 'PATROL_ZONE', description: zoneSetupNote, timeoutSeconds: 900, retryCount: 1, retryDelaySeconds: 5, status: 'ENABLED' as const, staticConfig: { schemaVersion: 1, zoneKey: sampleZoneKey, pathPattern: 'ZIGZAG', coverageRequired: 100, maxSpeed: 0.15 }, inputContract: {}, outputMapping: {} }]
        },
        {
          name: vi ? 'Kiểm tra môi trường' : 'Inspect environment', taskType: 'SENSE_AND_DETECT',
          description: vi ? 'Đọc cảm biến khói và nhiệt độ trong khu vực.' : 'Read smoke and temperature sensors in the area.',
          steps: [{ name: vi ? 'Đọc cảm biến' : 'Read environment sensors', stepType: 'SENSE_AND_DETECT', action: 'READ_ENVIRONMENT', description: '', timeoutSeconds: 60, retryCount: 1, retryDelaySeconds: 3, status: 'ENABLED' as const, staticConfig: { schemaVersion: 1, sensors: ['SMOKE', 'TEMPERATURE'], durationSeconds: 5, sampleIntervalMs: 500 }, inputContract: {}, outputMapping: {} }]
        },
        {
          name: vi ? 'Xử lý dấu hiệu bất thường' : 'Handle detected incidents', taskType: 'INCIDENT_RESPONSE',
          description: vi ? 'Các bước minh họa trong Flow 1; điều kiện phân nhánh cần runtime hỗ trợ.' : 'Flow 1 illustration; conditional branching requires runtime support.',
          steps: [
            { name: vi ? 'Kiểm tra dấu hiệu cháy' : 'Check for fire', stepType: 'CONDITION', action: 'CHECK_IF', description: '', timeoutSeconds: 10, retryCount: 0, retryDelaySeconds: 0, status: 'ENABLED' as const, staticConfig: { schemaVersion: 1, leftOperand: 'fireDetected', operator: 'EQ', rightOperand: true, onTrue: 'Capture fire evidence', onFalse: 'Check unknown person' }, inputContract: {}, outputMapping: {} },
            { name: vi ? 'Chụp bằng chứng' : 'Capture evidence', stepType: 'EXECUTE_ACTION', action: 'CAPTURE_MEDIA', description: '', timeoutSeconds: 60, retryCount: 1, retryDelaySeconds: 3, status: 'ENABLED' as const, staticConfig: { schemaVersion: 1, mode: 'SNAPSHOT', storageRequired: true }, inputContract: {}, outputMapping: {} },
            { name: vi ? 'Phát còi cảnh báo' : 'Sound alarm', stepType: 'EXECUTE_ACTION', action: 'PLAY_AUDIO', description: '', timeoutSeconds: 30, retryCount: 0, retryDelaySeconds: 0, status: 'ENABLED' as const, staticConfig: { schemaVersion: 1, mode: 'SIREN' }, inputContract: {}, outputMapping: {} },
            { name: vi ? 'Ghi cảnh báo sự cố' : 'Log incident alert', stepType: 'NOTIFY', action: 'PUSH_ALERT', description: '', timeoutSeconds: 30, retryCount: 1, retryDelaySeconds: 3, status: 'ENABLED' as const, staticConfig: { schemaVersion: 1, alertType: 'FIRE_OR_INTRUDER', severity: 'CRITICAL', message: vi ? 'Phát hiện dấu hiệu cần kiểm tra.' : 'An incident requires attention.' }, inputContract: {}, outputMapping: {} }
          ]
        },
        {
          name: vi ? 'Kết thúc vòng tuần tra' : 'Complete patrol cycle', taskType: 'COMPLETION',
          description: vi ? 'Ghi nhận hoàn tất vòng kiểm tra.' : 'Record completion of the inspection cycle.',
          steps: [{ name: vi ? 'Ghi sự kiện hoàn tất' : 'Log completion event', stepType: 'NOTIFY', action: 'LOG_EVENT', description: '', timeoutSeconds: 15, retryCount: 0, retryDelaySeconds: 0, status: 'ENABLED' as const, staticConfig: { schemaVersion: 1, eventType: 'ALL_ZONES_COMPLETE', severity: 'INFO', description: vi ? 'Đã hoàn tất vòng kiểm tra.' : 'Patrol inspection cycle completed.' }, inputContract: {}, outputMapping: {} }]
        }
      ];
      for (const sampleTask of sampleTasks) {
        const task = await workflowApi.addTask(houseId, workflowId, { name: sampleTask.name, taskType: sampleTask.taskType, description: sampleTask.description, required: true, status: 'ENABLED' });
        createdTaskIds.push(task.taskId);
        for (const step of sampleTask.steps) await workflowApi.addStep(houseId, workflowId, task.taskId, step);
      }
      setNotice({ ok: true, text: vi ? `Đã tạo bản nháp Flow 1 từ mẫu BE với 4 task và 7 step. ${zoneSetupNote} Luồng nhánh/lặp chưa được runtime hỗ trợ nên chưa thể kích hoạt hoặc chạy robot.` : `Created a Flow 1 draft from the BE sample with 4 tasks and 7 steps. ${zoneSetupNote} Branching/loops are not supported by the runtime, so this cannot be activated or run on a robot.` });
      if (selectionVersionRef.current === selectionAtStart) {
        selectedIdRef.current = workflowId;
        await refresh(workflowId);
      } else await refresh();
    } catch (e) {
      if (workflowId !== null) {
        try { for (const taskId of createdTaskIds.reverse()) await workflowApi.deleteTask(houseId, workflowId, taskId); await workflowApi.remove(houseId, workflowId); }
        catch { /* keep and reload a partial draft if cleanup is blocked */ }
      }
      setNotice({ ok: false, text: e instanceof Error ? e.message : (vi ? 'Không thể tạo workflow mẫu.' : 'Could not create the sample workflow.') });
      await refresh();
    } finally { createSampleInFlightRef.current = false; setLoading(false); }
  };
  const addTask = async () => {
    if (!selected || !houseId) return;
    const raw = await prompt({ title: vi ? 'Thêm công việc vào quy trình' : 'Add a workflow task', description: vi ? `Nhập tên task mới cho “${selected.name}”. Bạn có thể cấu hình các bước sau khi tạo.` : `Enter a name for a new task in “${selected.name}”. You can configure its steps after creating it.`, inputLabel: vi ? 'Tên công việc' : 'Task name', inputPlaceholder: vi ? 'Ví dụ: Tuần tra tầng 1' : 'Example: Patrol floor 1', confirmLabel: vi ? 'Thêm task' : 'Add task', cancelLabel: vi ? 'Hủy' : 'Cancel' });
    if (!raw?.trim()) return;
    const body: WorkflowTaskWrite = { name: raw.trim(), taskType: 'SEQUENCE', description: '', required: true, status: 'ENABLED' };
    if (await act(() => workflowApi.addTask(houseId, selected.workflowId, body), vi ? 'Đã thêm task.' : 'Task added.')) await refresh();
  };
  const editTask = async (task: WorkflowDefinition['tasks'][number]) => {
    if (!selected || !houseId) return;
    const name = await prompt({ title: vi ? 'Đổi tên công việc' : 'Rename task', description: vi ? `Cập nhật tên cho task trong “${selected.name}”.` : `Update the task name in “${selected.name}”.`, inputLabel: vi ? 'Tên công việc' : 'Task name', defaultValue: task.name, confirmLabel: vi ? 'Lưu tên' : 'Save name', cancelLabel: vi ? 'Hủy' : 'Cancel' });
    if (!name?.trim()) return;
    const body: WorkflowTaskWrite = { name: name.trim(), taskType: task.taskType || '', description: task.description || '', required: task.required, status: task.status === 'ENABLED' ? 'ENABLED' : 'DISABLED' };
    if (await act(() => workflowApi.updateTask(houseId, selected.workflowId, task.taskId, body), vi ? 'Đã cập nhật task.' : 'Task updated.')) await refresh();
  };
  const addStep = (taskId: number) => { const draft = newStepDraft(taskId, endpoints[0]?.endpointKey || ''); draft.name = vi ? 'Đi tới điểm đến' : 'Go to destination'; setStepDraft(draft); };
  const editStep = (taskId: number, step: WorkflowDefinition['tasks'][number]['steps'][number]) => { const config = step.staticConfig || {}; setStepDraft({ ...newStepDraft(taskId), stepId: step.stepId, name: step.name, description: step.description || '', action: (['MOVE_TO_POINT', 'PATROL_ZONE', 'DOCK'].includes(step.action) ? step.action : 'MOVE_TO_POINT') as StepEditorDraft['action'], endpointKey: String(config.endpointKey || config.dockEndpointKey || endpoints[0]?.endpointKey || ''), zoneKey: String(config.zoneKey || zones[0]?.zoneKey || ''), pathPattern: config.pathPattern === 'WALL_FOLLOWING' ? 'WALL_FOLLOWING' : 'ZIGZAG', coverageRequired: Number(config.coverageRequired ?? 80), maxSpeed: Number(config.maxSpeed ?? 0.15), timeoutSeconds: step.timeoutSeconds ?? 120 }); };
  const saveStep = async () => { if (!selected || !houseId || !stepDraft) return; const { taskId, stepId, ...draft } = stepDraft; const resourceKey = draft.action === 'PATROL_ZONE' ? draft.zoneKey : draft.endpointKey; if (!draft.name.trim() || !resourceKey || draft.maxSpeed <= 0 || draft.maxSpeed > maxSpeedLimit || draft.timeoutSeconds < 1) { setNotice({ ok: false, text: vi ? `Kiểm tra tên bước, điểm/vùng, tốc độ (0–${maxSpeedLimit.toFixed(2)} m/s) và thời gian chờ.` : `Check the step name, destination, speed (0–${maxSpeedLimit.toFixed(2)} m/s), and timeout.` }); return; } const staticConfig: Record<string, unknown> = draft.action === 'MOVE_TO_POINT' ? { schemaVersion: 1, endpointKey: draft.endpointKey, maxSpeed: draft.maxSpeed } : draft.action === 'DOCK' ? { schemaVersion: 1, dockEndpointKey: draft.endpointKey, maxSpeed: draft.maxSpeed } : { schemaVersion: 1, zoneKey: draft.zoneKey, pathPattern: draft.pathPattern, coverageRequired: draft.coverageRequired, maxSpeed: draft.maxSpeed }; const body: WorkflowStepWrite = { name: draft.name.trim(), stepType: 'NAVIGATE', action: draft.action, description: draft.description.trim(), timeoutSeconds: draft.timeoutSeconds, retryCount: 0, retryDelaySeconds: 0, status: 'ENABLED', staticConfig, inputContract: {}, outputMapping: {} }; setSavingStep(true); const ok = await act(() => stepId ? workflowApi.updateStep(houseId, selected.workflowId, taskId, stepId, body) : workflowApi.addStep(houseId, selected.workflowId, taskId, body), vi ? (stepId ? 'Đã cập nhật bước.' : 'Đã thêm bước.') : (stepId ? 'Step updated.' : 'Step added.')); if (ok) { setStepDraft(null); await refresh(); } setSavingStep(false); };
  const remove = async (kind: 'task' | 'step', taskId: number, stepId?: number) => {
    if (!selected || !houseId) return;
    const task = selected.tasks?.find(item => item.taskId === taskId);
    const step = task?.steps?.find(item => item.stepId === stepId);
    const label = kind === 'task' ? task?.name : step?.name;
    const accepted = await confirm({ title: kind === 'task' ? (vi ? 'Xóa task khỏi quy trình?' : 'Delete this task?') : (vi ? 'Xóa bước khỏi task?' : 'Delete this step?'), description: vi ? `“${label || (kind === 'task' ? 'Task' : 'Bước')}” sẽ bị xóa khỏi “${selected.name}”. Thao tác này không thể hoàn tác.` : `“${label || (kind === 'task' ? 'Task' : 'Step')}” will be removed from “${selected.name}”. This cannot be undone.`, confirmLabel: vi ? 'Xóa mục' : 'Delete item', cancelLabel: vi ? 'Giữ lại' : 'Keep item', tone: 'danger' });
    if (!accepted) return;
    const fn = kind === 'task' ? () => workflowApi.deleteTask(houseId, selected.workflowId, taskId) : () => workflowApi.deleteStep(houseId, selected.workflowId, taskId, stepId!);
    if (await act(fn, vi ? 'Đã xóa.' : 'Deleted.')) await refresh();
  };
  const move = async (kind: 'task' | 'step', taskId: number | null, ids: number[], index: number, delta: number) => {
    if (!selected || !houseId || reorderInFlightRef.current || index + delta < 0 || index + delta >= ids.length) return;
    const workflowId = selected.workflowId;
    const selectionVersion = selectionVersionRef.current;
    const previous = selected;
    const next = [...ids];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    const key = kind === 'task' ? `tasks:${workflowId}` : `steps:${workflowId}:${taskId}`;
    const reorderSequence = <T extends { sequenceNo: number }>(rows: T[], orderedIds: number[], getId: (row: T) => number) => {
      const byId = new Map(rows.map(row => [getId(row), row]));
      return orderedIds.map((id, sequenceNo) => {
        const row = byId.get(id);
        return row ? { ...row, sequenceNo: sequenceNo + 1 } : undefined;
      }).filter((row): row is T => Boolean(row));
    };
    const optimistic = kind === 'task'
      ? { ...previous, tasks: reorderSequence<WorkflowTask>(previous.tasks || [], next, task => task.taskId) }
      : { ...previous, tasks: (previous.tasks || []).map(task => task.taskId === taskId ? { ...task, steps: reorderSequence<WorkflowStep>(task.steps || [], next, step => step.stepId) } : task) };
    reorderInFlightRef.current = true;
    setPendingReorder(key);
    setSelected(optimistic);
    try {
      const result = kind === 'task'
        ? await workflowApi.reorderTasks(houseId, workflowId, next)
        : await workflowApi.reorderSteps(houseId, workflowId, taskId!, next);
      if (selectionVersionRef.current === selectionVersion && selectedIdRef.current === workflowId) setSelected(result);
      setNotice({ ok: true, text: vi ? 'Đã lưu thứ tự mới.' : 'New order saved.' });
    } catch (error) {
      if (selectionVersionRef.current === selectionVersion && selectedIdRef.current === workflowId) setSelected(previous);
      setNotice({ ok: false, text: error instanceof Error ? error.message : (vi ? 'Không thể lưu thứ tự bước.' : 'Could not save the step order.') });
    } finally {
      reorderInFlightRef.current = false;
      setPendingReorder(null);
    }
  };
  const lifecycle = async (action: 'activate' | 'deactivate' | 'archive' | 'version' | 'validate') => {
    if (!selected || !houseId) return;
    const workflowId = selected.workflowId;
    const selectionVersion = selectionVersionRef.current;
    if (action === 'validate') {
      await act(async () => {
        const result = await workflowApi.validate(houseId, workflowId);
        if (selectionVersionRef.current === selectionVersion && selectedIdRef.current === workflowId) setValidation(result);
      }, vi ? 'Đã kiểm tra workflow.' : 'Workflow validated.');
      return;
    }
    if (action === 'version') {
      if (!await confirm({ title: vi ? 'Tạo phiên bản nháp mới?' : 'Create a new draft version?', description: vi ? `BE sẽ tạo một phiên bản nháp mới dựa trên “${selected.name}”. Phiên bản hiện tại vẫn được giữ nguyên.` : `The BE will create a new draft based on “${selected.name}”. The current version will remain unchanged.`, confirmLabel: vi ? 'Tạo phiên bản' : 'Create version', cancelLabel: vi ? 'Tiếp tục chỉnh bản này' : 'Keep editing this version', tone: 'info' })) return;
      if (await act(() => workflowApi.version(houseId, workflowId), vi ? 'Đã tạo phiên bản nháp.' : 'New draft version created.')) await refresh();
      return;
    }
    const actionCopy = action === 'activate'
      ? { title: vi ? 'Kích hoạt quy trình này?' : 'Activate this workflow?', description: vi ? `“${selected.name}” sẽ trở thành quy trình đang hoạt động và có thể được dùng để tạo liên kết nhiệm vụ.` : `“${selected.name}” will become active and can be used to create mission bindings.`, confirmLabel: vi ? 'Kích hoạt' : 'Activate', tone: 'primary' as const }
      : action === 'deactivate'
        ? { title: vi ? 'Ngừng hoạt động quy trình?' : 'Deactivate this workflow?', description: vi ? `“${selected.name}” sẽ không còn được chọn cho liên kết mới cho đến khi được kích hoạt lại.` : `“${selected.name}” will no longer be available for new bindings until reactivated.`, confirmLabel: vi ? 'Ngừng hoạt động' : 'Deactivate', tone: 'danger' as const }
        : { title: vi ? 'Lưu trữ quy trình?' : 'Archive this workflow?', description: vi ? `“${selected.name}” sẽ được đưa vào kho lưu trữ và không còn dùng để tạo liên kết mới.` : `“${selected.name}” will be archived and unavailable for new bindings.`, confirmLabel: vi ? 'Lưu trữ' : 'Archive', tone: 'danger' as const };
    if (!await confirm({ ...actionCopy, cancelLabel: vi ? 'Hủy' : 'Cancel' })) return;
    if (await act(() => workflowApi.lifecycle(houseId, workflowId, action), vi ? 'Đã cập nhật trạng thái workflow.' : 'Workflow status updated.')) await refresh();
  };
  if (!houseId) return <EmptyNotice lang={lang} />;
  return <div className="mx-auto max-w-7xl p-5 sm:p-7"><PageHeading lang={lang} title={vi ? 'Quy trình robot' : 'Robot workflows'} subtitle={vi ? 'Tạo quy trình theo capability BE và chọn điểm đến trực tiếp từ bản đồ.' : 'Build workflows from backend capabilities and choose destinations from the map.'} onRefresh={() => { void refresh(); void loadStepCatalog(); }} loading={loading || stepCatalogLoading} action={isOwner ? <><button className={secondary} disabled={loading} onClick={() => void createSample()}><Plus className="h-4 w-4" />{vi ? 'Tạo mẫu Flow 1 (BE)' : 'Create BE Flow 1 sample'}</button><button className={primary} onClick={startNewWorkflow}><Plus className="h-4 w-4" />{vi ? 'Tạo quy trình' : 'New workflow'}</button></> : null} />
    <Notice value={notice} />
    {resourceNotice && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">{resourceNotice}</div>}
    {capabilities && <div className="mb-4 flex items-start gap-2 rounded-lg border border-sky-100 bg-sky-50 px-3 py-2.5 text-xs leading-5 text-sky-900"><Activity className="mt-0.5 h-4 w-4 shrink-0"/><span>{executableNavigation.length ? (vi ? `BE đang khai báo ${executableNavigation.join(', ')} có handler. Capability này chưa xác nhận Gateway đang kết nối hoặc robot đã sẵn sàng.` : `The backend reports handlers for ${executableNavigation.join(', ')}. This does not confirm an active Gateway connection or a ready robot.`) : (vi ? 'BE chưa khai báo action điều hướng có handler thực thi. Bạn vẫn có thể lưu bản nháp để cấu hình, nhưng chưa thể chạy workflow.' : 'The backend reports no executable navigation handler. You can save a draft, but it cannot be run yet.')}</span></div>}
    {showForm && <div className="mb-5 rounded-xl border border-sky-200 bg-white p-4 shadow-sm"><h3 className="mb-3 text-sm font-bold">{selected ? (vi ? 'Sửa thông tin quy trình' : 'Edit workflow') : (vi ? 'Quy trình mới' : 'New workflow')}</h3><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">{vi ? 'Tên quy trình' : 'Workflow name'}<input className={`${field} mt-1`} maxLength={255} value={form.name} disabled={savingWorkflow} onChange={e => setForm({ ...form, name: e.target.value })} /></label><label className="text-xs font-semibold text-slate-600">{vi ? 'Loại quy trình' : 'Workflow type'}<select className={`${field} mt-1`} value={form.workflowType} disabled={savingWorkflow} onChange={e => setForm({ ...form, workflowType: e.target.value })}><option value="PATROL">{vi ? 'Tuần tra' : 'Patrol'}</option><option value="NAVIGATION">{vi ? 'Điều hướng' : 'Navigation'}</option><option value="INSPECTION">{vi ? 'Kiểm tra' : 'Inspection'}</option></select></label><label className="text-xs font-semibold text-slate-600 sm:col-span-2">{vi ? 'Mô tả' : 'Description'}<input className={`${field} mt-1`} maxLength={2000} value={form.description} disabled={savingWorkflow} onChange={e => setForm({ ...form, description: e.target.value })} /></label></div><p className="mt-3 text-[11px] text-slate-500">{vi ? 'Cấu hình biến nâng cao đang để trống theo hợp đồng Workflow v1 của BE.' : 'Advanced variable contracts are left empty to match the backend Workflow v1 contract.'}</p><div className="mt-3 flex justify-end gap-2"><button className={secondary} disabled={savingWorkflow} onClick={() => setShowForm(false)}>{vi ? 'Đóng' : 'Close'}</button><button className={primary} disabled={savingWorkflow || !form.name.trim()} onClick={() => void saveWorkflow()}>{savingWorkflow ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Save className="h-4 w-4"/>}{savingWorkflow ? (vi ? 'Đang lưu…' : 'Saving…') : (vi ? 'Lưu' : 'Save')}</button></div></div>}
    {stepCatalogError && <div role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">{vi ? 'Không thể tải danh mục Step Type từ BE; hãy thử làm mới trước khi thêm bước.' : 'Could not load the backend Step Type catalog. Refresh before adding a step.'} {stepCatalogError}</div>}
    {stepDraft && <StepEditorDialog draft={stepDraft} endpoints={endpoints} zones={zones} stepTypes={stepTypes} actions={navigationActions} pathPatterns={navigateCapability?.pathPatterns || ['ZIGZAG','WALL_FOLLOWING']} maxSpeedLimit={maxSpeedLimit} vi={vi} saving={savingStep} onChange={setStepDraft} onClose={() => setStepDraft(null)} onSave={() => void saveStep()} />}
    <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]"><section className="rounded-xl border border-slate-200 bg-white p-3"><div className="mb-2 flex items-center justify-between px-1"><h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">{vi ? 'Quy trình' : 'Workflows'}</h3><span className="text-[10px] text-slate-400">{items.length}</span></div>{loading && !items.length ? <Loading lang={lang}/> : items.length ? <div className="space-y-1">{items.map(w => <button key={w.workflowId} onClick={() => void selectWorkflow(w)} className={`w-full rounded-lg px-3 py-2.5 text-left ${selected?.workflowId === w.workflowId ? 'bg-sky-50 ring-1 ring-sky-200' : 'hover:bg-slate-50'}`}><span className="block truncate text-xs font-semibold text-slate-800">{w.name}</span><span className="mt-1 flex items-center gap-2 text-[10px] text-slate-500"><span>v{w.versionNo}</span><span>·</span><span>{w.status}</span><span>·</span><span>ID {w.workflowId}</span></span></button>)}</div> : <p className="px-2 py-8 text-center text-xs text-slate-400">{vi ? 'Chưa có quy trình.' : 'No workflows yet.'}</p>}</section>
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">{selected ? <><div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4"><div><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold text-slate-900">{selected.name}</h2><span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">{selected.status}</span><span className="text-[11px] text-slate-400">v{selected.versionNo} · #{selected.workflowId}</span></div><p className="mt-1 text-xs text-slate-500">{selected.description || (vi ? 'Chưa có mô tả.' : 'No description.')}</p></div><div className="flex flex-wrap gap-2">{editable && <button className={secondary} onClick={() => { setForm({ name: selected.name, description: selected.description || '', workflowType: selected.workflowType, template: selected.template, variableContract: selected.variableContract || {} }); setShowForm(true); }}>{vi ? 'Sửa thông tin' : 'Edit details'}</button>}<button className={secondary} onClick={() => void lifecycle('validate')}>{vi ? 'Kiểm tra' : 'Validate'}</button>{selected.status === 'DRAFT' && <button className={secondary} onClick={() => void lifecycle('activate')}>{vi ? 'Kích hoạt' : 'Activate'}</button>}{selected.status === 'ACTIVE' && <button className={secondary} onClick={() => void lifecycle('deactivate')}>{vi ? 'Ngừng hoạt động' : 'Deactivate'}</button>}{selected.status !== 'ARCHIVED' && <button className={secondary} onClick={() => void lifecycle('archive')}>{vi ? 'Lưu trữ' : 'Archive'}</button>}<button className={secondary} onClick={() => void lifecycle('version')}>{vi ? 'Tạo phiên bản' : 'New version'}</button>{selected.status === 'DRAFT' && <button className="inline-flex items-center gap-2 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50" onClick={async () => { const accepted = await confirm({ title: vi ? 'Xóa workflow nháp?' : 'Delete draft workflow?', description: vi ? `Bản nháp “${selected.name}” và cấu hình task/bước bên trong sẽ bị xóa. Thao tác này không thể hoàn tác.` : `Draft “${selected.name}” and all its tasks and steps will be deleted. This cannot be undone.`, confirmLabel: vi ? 'Xóa bản nháp' : 'Delete draft', cancelLabel: vi ? 'Giữ bản nháp' : 'Keep draft', tone: 'danger' }); if (accepted) void act(() => workflowApi.remove(houseId, selected.workflowId), vi ? 'Đã xóa workflow.' : 'Workflow deleted.').then(ok => ok && refresh()); }}>{vi ? 'Xóa nháp' : 'Delete draft'}</button>}</div></div>
    {validation && <div className={`my-3 rounded-lg border p-3 text-xs ${validation.valid ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}><b>{validation.valid ? (vi ? 'Quy trình hợp lệ' : 'Workflow is valid') : (vi ? 'Cần chỉnh sửa' : 'Issues found')}</b>{validation.issues.map((x,i) => <p key={i} className="mt-1">{x.path}: {x.message} ({x.code})</p>)}</div>}
    <div className="mt-4 flex items-center justify-between"><div className="flex items-center gap-2"><h3 className="text-sm font-bold">{vi ? 'Công việc & bước thực hiện' : 'Tasks & steps'}</h3>{pendingReorder && <span role="status" aria-live="polite" className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-medium text-sky-700"><LoaderCircle className="h-3 w-3 animate-spin"/>{vi ? 'Đang lưu thứ tự…' : 'Saving order…'}</span>}</div>{editable && <button className={primary} disabled={pendingReorder !== null} onClick={() => void addTask()}><Plus className="h-4 w-4"/>{vi ? 'Thêm task' : 'Add task'}</button>}</div>
    <div className="mt-3 space-y-3">{selected.tasks?.length ? selected.tasks.map((task, ti) => <article key={task.taskId} className="rounded-xl border border-slate-200"><div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2.5"><div className="flex min-w-0 items-center gap-2"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-white text-[10px] font-bold text-slate-500">{ti+1}</span><div className="min-w-0"><p className="truncate text-xs font-semibold text-slate-800">{task.name}</p><p className="text-[10px] text-slate-500">{task.taskType || 'TASK'} · {task.status}</p></div></div>{editable && <div className="flex gap-1"><button className={secondary} disabled={ti===0} onClick={() => void move('task',null,selected.tasks.map(t=>t.taskId),ti,-1)}>↑</button><button className={secondary} disabled={ti===selected.tasks.length-1} onClick={() => void move('task',null,selected.tasks.map(t=>t.taskId),ti,1)}>↓</button><button className={secondary} onClick={() => void editTask(task)}>{vi?'Sửa':'Edit'}</button><button className="rounded-lg p-2 text-rose-500 hover:bg-rose-50" onClick={() => void remove('task',task.taskId)} aria-label="Delete task"><Trash2 className="h-4 w-4"/></button><button className={primary} onClick={() => addStep(task.taskId)}><Plus className="h-3.5 w-3.5"/>{vi?'Thêm bước':'Add step'}</button></div>}</div><div className="divide-y divide-slate-100">{task.steps?.length ? task.steps.map((step, si) => <div key={step.stepId} className="flex items-start justify-between gap-2 px-3 py-3"><div className="flex min-w-0 items-start gap-2"><span className="mt-0.5 text-slate-400"><CircleDashed className="h-4 w-4"/></span><div className="min-w-0"><p className="text-xs font-semibold text-slate-700">{si+1}. {step.name}</p><p className="mt-1 text-[10px] text-slate-500">{step.stepType} / {step.action} · {step.status}{step.timeoutSeconds ? ` · ${step.timeoutSeconds}s` : ''}</p><p className="mt-1 text-[11px] text-slate-600">{describeStep(step,endpoints,zones,vi)}</p></div></div>{editable && <div className="flex shrink-0 gap-1"><button className={secondary} disabled={si===0} onClick={() => void move('step',task.taskId,task.steps.map(s=>s.stepId),si,-1)}>↑</button><button className={secondary} disabled={si===task.steps.length-1} onClick={() => void move('step',task.taskId,task.steps.map(s=>s.stepId),si,1)}>↓</button><button className={secondary} onClick={() => editStep(task.taskId,step)}>{vi?'Sửa':'Edit'}</button><button className="rounded-lg p-2 text-rose-500 hover:bg-rose-50" onClick={() => void remove('step',task.taskId,step.stepId)} aria-label="Delete step"><Trash2 className="h-4 w-4"/></button></div>}</div>) : <p className="px-4 py-4 text-xs text-slate-400">{vi ? 'Task này chưa có step.' : 'This task has no steps.'}</p>}</div></article>) : <p className="rounded-lg bg-slate-50 px-4 py-8 text-center text-xs text-slate-400">{vi ? 'Chưa có task. Thêm task để bắt đầu xây dựng quy trình.' : 'No tasks yet. Add a task to build the workflow.'}</p>}</div>
    {capabilities && <details className="mt-5 rounded-lg border border-slate-200 p-3"><summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-slate-600"><ChevronRight className="h-4 w-4"/>{vi ? 'Khả năng thực thi từ backend' : 'Backend execution capabilities'}</summary><div className="mt-3 grid gap-2 sm:grid-cols-2">{actionCatalog.map(item=><div key={`${item.type}-${item.action}`} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px]"><span className="min-w-0"><span className="font-semibold text-slate-700">{actionNames[item.action||'']||item.action}</span><span className="ml-1 font-mono text-[9px] text-slate-400">{item.type} / {item.action}</span></span><span className={`shrink-0 rounded px-2 py-1 text-[9px] font-semibold ${item.executable?'bg-emerald-100 text-emerald-700':'bg-slate-200 text-slate-500'}`}>{item.executable?(vi?'Có handler':'Handler available'):(vi?'Chưa có handler':'No handler')}</span></div>)}</div>{navigateCapability&&<p className="mt-3 text-[10px] text-slate-500">{vi?`Giới hạn tốc độ: ${maxSpeedLimit.toFixed(2)} m/s. Kiểu tuần tra: ${(navigateCapability.pathPatterns||[]).join(', ')}.`:`Speed limit: ${maxSpeedLimit.toFixed(2)} m/s. Patrol patterns: ${(navigateCapability.pathPatterns||[]).join(', ')}.`}</p>}</details>}
    </> : <p className="py-16 text-center text-xs text-slate-400">{vi ? 'Chọn quy trình bên trái để xem chi tiết.' : 'Select a workflow to see its details.'}</p>}</section></div></div>;
};

export const WorkflowBindingsPanel: React.FC<Props> = ({ lang, houseId, isOwner }) => {
  const vi = viOf(lang); const { notice, setNotice, act } = useNotice(); const [bindings,setBindings]=useState<WorkflowBinding[]>([]); const [library,setLibrary]=useState<WorkflowLibraryVersion[]>([]); const [drafts,setDrafts]=useState<Record<number,{parameters:Record<string,unknown>;member:boolean}>>({}); const [loading,setLoading]=useState(false); const [versionId,setVersionId]=useState(''); const [parameters,setParameters]=useState<Record<string,unknown>>({}); const [member,setMember]=useState(false); const [busy,setBusy]=useState(false); const [endpoints,setEndpoints]=useState<EndpointView[]>([]); const [zones,setZones]=useState<ZoneView[]>([]);
  useEffect(() => {
    if (!houseId) { setEndpoints([]); setZones([]); return; }
    let current = true;
    mappingApi.getMap(houseId).then(async map => {
      const [ep, z] = await Promise.all([mappingApi.listEndpoints(map.mapId), mappingApi.listZones(map.mapId)]);
      if (current) { setEndpoints(ep); setZones(z); }
    }).catch(() => { if (current) { setEndpoints([]); setZones([]); } });
    return () => { current = false; };
  }, [houseId]);
  const refreshVersionRef = useRef(0);
  const refresh = useCallback(async () => {
    if (!houseId) return;
    const requestVersion = ++refreshVersionRef.current;
    setLoading(true);
    try {
      const page = await workflowApi.bindings(houseId);
      const rows = pageItems(page);
      const libraryRows = isOwner ? pageItems(await workflowApi.library(houseId, 0, 100)) : [];
      if (refreshVersionRef.current !== requestVersion) return;
      setBindings(rows);
      setDrafts(Object.fromEntries(rows.map(row => [row.bindingId, { parameters: row.parameters || {}, member: row.memberExecutionEnabled }])));
      setLibrary(libraryRows);
    } catch (e) {
      if (refreshVersionRef.current === requestVersion) setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load bindings.' });
    } finally {
      if (refreshVersionRef.current === requestVersion) setLoading(false);
    }
  }, [houseId, isOwner, setNotice]);
  useEffect(() => { void refresh(); return () => { refreshVersionRef.current += 1; }; }, [refresh]);
  const create=async()=>{if(!houseId||!versionId)return;const version=library.find(item=>String(item.versionId)===versionId);const defs=parameterDefinitions(version);if(Object.entries(defs).some(([key,type])=>parameters[key]===undefined||parameters[key]===''||((type==='ENDPOINT_KEY'||type==='ZONE_KEY')&&typeof parameters[key]!=='string'))){setNotice({ok:false,text:vi?'Hãy nhập đủ các tham số bắt buộc.':'Complete all required parameters.'});return;}setBusy(true);if(await act(()=>workflowApi.createBinding(houseId,{versionId:Number(versionId),parameters,enabled:true,memberExecutionEnabled:member,revision:0}),vi?'Đã liên kết quy trình với nhà.':'Workflow linked to this home.')){setVersionId('');setParameters({});await refresh();}setBusy(false);};
  const update=async(b:WorkflowBinding)=>{if(!houseId)return;const body={versionId:b.versionId,parameters:b.parameters||{},enabled:!b.enabled,memberExecutionEnabled:b.memberExecutionEnabled,revision:b.revision};if(await act(()=>workflowApi.updateBinding(houseId,b.bindingId,body),vi?'Đã cập nhật quyền chạy.':'Execution settings updated.'))await refresh();};
  const saveBinding=async(b:WorkflowBinding)=>{if(!houseId)return;const params=drafts[b.bindingId]?.parameters||b.parameters||{};if(await act(()=>workflowApi.updateBinding(houseId,b.bindingId,{versionId:b.versionId,parameters:params,enabled:b.enabled,memberExecutionEnabled:drafts[b.bindingId]?.member??b.memberExecutionEnabled,revision:b.revision}),vi?'Đã lưu cấu hình liên kết.':'Binding settings saved.'))await refresh();};
  return <div className="mx-auto max-w-6xl p-5 sm:p-7"><PageHeading lang={lang} title={vi?'Thư viện & liên kết':'Library & bindings'} subtitle={vi?'Chọn phiên bản quy trình đã phát hành và cấu hình quyền chạy cho ngôi nhà.' :'Choose a published workflow version and configure who can run it for this home.'} onRefresh={()=>void refresh()} loading={loading}/><Notice value={notice}/>{!isOwner&&<div className="mb-4 rounded-lg border border-sky-100 bg-sky-50 p-3 text-xs text-sky-800">{vi?'Bạn có thể xem các quy trình được chia sẻ. Chỉ Chủ nhà mới được tạo hoặc chỉnh sửa liên kết.':'You can view shared workflows. Only the Owner can create or change bindings.'}</div>}
    {isOwner&&<section className="mb-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><h2 className="text-sm font-bold">{vi?'Thêm quy trình vào nhà':'Add a workflow to this home'}</h2><p className="mt-1 text-xs text-slate-500">{vi?'Chọn phiên bản đã phát hành, sau đó điền các tham số theo đúng loại dữ liệu của quy trình.':'Choose a published version, then fill its typed parameters.'}</p><div className="mt-4 flex flex-col gap-3 sm:flex-row"><select className={field} value={versionId} onChange={e=>{const next=e.target.value;setVersionId(next);const v=library.find(item=>String(item.versionId)===next);setParameters(parameterValues(parameterDefinitions(v),endpoints,zones));}}><option value="">{vi?'Chọn phiên bản đã phát hành':'Choose published version'}</option>{library.map(v=><option key={v.versionId} value={v.versionId}>{String(v.definitionDocument?.workflow?.name||`Workflow ${v.definitionId}`)} · v{v.versionNo}</option>)}</select><button className={primary} disabled={busy||!versionId} onClick={()=>void create()}>{busy?<LoaderCircle className="h-4 w-4 animate-spin"/>:<Plus className="h-4 w-4"/>}{vi?'Tạo liên kết':'Create binding'}</button></div>{versionId&&<ParameterFields definitions={parameterDefinitions(library.find(item=>String(item.versionId)===versionId))} values={parameters} endpoints={endpoints} zones={zones} vi={vi} onChange={(key,value)=>setParameters(prev=>({...prev,[key]:value}))}/>}<label className="mt-3 flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={member} onChange={e=>setMember(e.target.checked)}/>{vi?'Cho phép thành viên chạy và điều khiển nhiệm vụ của họ':'Allow members to run and control their own missions'}</label>{!library.length&&!loading&&<p className="mt-3 text-xs text-amber-700">{vi?'Chưa có phiên bản nào được phát hành cho thư viện.':'No published versions are available in the library yet.'}</p>}</section>}
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-bold">{vi?'Quy trình đã liên kết':'Linked workflows'}</h2><p className="mt-1 text-xs text-slate-500">{bindings.length} {vi?'liên kết':'bindings'}</p></div></div>{loading&&!bindings.length?<Loading lang={lang}/>:bindings.length?<div className="space-y-3">{bindings.map(b=>{const defs=parameterDefinitions(library.find(item=>item.versionId===b.versionId));const values=drafts[b.bindingId]?.parameters||b.parameters||{};return <article key={b.bindingId} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold text-slate-800">{vi?'Quy trình':'Workflow'} #{b.workflowId}</p><p className="mt-1 text-[11px] text-slate-500">Version #{b.versionId} · Binding #{b.bindingId} · r{b.revision}</p><div className="mt-2 flex flex-wrap gap-2"><Pill active={b.enabled} label={b.enabled?(vi?'Đang bật':'Enabled'):(vi?'Đã tắt':'Disabled')}/><Pill active={b.memberExecutionEnabled} label={b.memberExecutionEnabled?(vi?'Thành viên được chạy':'Members allowed'):(vi?'Chỉ chủ nhà':'Owner only')}/></div></div>{isOwner&&<div className="flex gap-2"><button className={secondary} onClick={()=>void update(b)}>{b.enabled?(vi?'Tắt':'Disable'):(vi?'Bật lại':'Enable')}</button>{b.enabled&&<button className="inline-flex items-center gap-2 rounded-lg border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50" onClick={()=>void act(()=>workflowApi.disableBinding(houseId!,b.bindingId),vi?'Đã ngừng nhận nhiệm vụ mới từ liên kết.':'Binding disabled for new missions.').then(ok=>ok&&refresh())}>{vi?'Ngừng dùng':'Disable'}</button>}</div>}</div>{isOwner&&<details className="mt-3 border-t border-slate-100 pt-3"><summary className="cursor-pointer text-xs font-semibold text-slate-600">{vi?'Cấu hình binding':'Binding configuration'}</summary><ParameterFields definitions={defs} values={values} endpoints={endpoints} zones={zones} vi={vi} onChange={(key,value)=>setDrafts(prev=>({...prev,[b.bindingId]:{parameters:{...(prev[b.bindingId]?.parameters||b.parameters||{}),[key]:value},member:prev[b.bindingId]?.member??b.memberExecutionEnabled}}))}/><label className="mt-2 flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={drafts[b.bindingId]?.member??b.memberExecutionEnabled} onChange={e=>setDrafts(prev=>({...prev,[b.bindingId]:{parameters:prev[b.bindingId]?.parameters||b.parameters||{},member:e.target.checked}}))}/>{vi?'Cho phép thành viên chạy nhiệm vụ của họ':'Allow members to run their own missions'}</label><button className={`${primary} mt-3`} onClick={()=>void saveBinding(b)}><Save className="h-4 w-4"/>{vi?'Lưu cấu hình':'Save settings'}</button></details>}</article>})}</div>:<p className="py-12 text-center text-xs text-slate-400">{vi?'Nhà này chưa liên kết quy trình nào.':'No workflows are linked to this home.'}</p>}</section></div>;
};

export const WorkflowRunsPanel: React.FC<Props> = ({ lang, houseId }) => {
  const vi=viOf(lang); const {notice,setNotice,act}=useNotice(); const [workflows,setWorkflows]=useState<WorkflowDefinition[]>([]); const [workflowId,setWorkflowId]=useState(''); const [robotId,setRobotId]=useState(''); const [runId,setRunId]=useState(''); const [run,setRun]=useState<WorkflowRun|null>(null); const [history,setHistory]=useState<Record<string,unknown>[]>([]); const [caps,setCaps]=useState<{catalogVersion:string;capabilities:Record<string,string[]>;owners:Record<string,string>}|null>(null); const [loading,setLoading]=useState(false); const [busy,setBusy]=useState(false);
  const workflowIdRef = useRef(workflowId); const workflowListRequestRef = useRef(0); const runLoadRequestRef = useRef(0); const capabilityRequestRef = useRef(0); const previousHouseRef = useRef(houseId);
  useEffect(() => { workflowIdRef.current = workflowId; }, [workflowId]);
  useEffect(() => {
    if (previousHouseRef.current === houseId) return;
    previousHouseRef.current = houseId;
    runLoadRequestRef.current += 1; capabilityRequestRef.current += 1;
    workflowIdRef.current = '';
    setWorkflowId(''); setRobotId(''); setRunId(''); setRun(null); setHistory([]); setCaps(null);
  }, [houseId]);
  useEffect(() => () => { runLoadRequestRef.current += 1; capabilityRequestRef.current += 1; }, []);
  const refreshDefinitions = useCallback(async () => {
    if (!houseId) { setWorkflows([]); return; }
    const requestVersion = ++workflowListRequestRef.current;
    setLoading(true);
    try {
      const rows = pageItems(await workflowApi.list(houseId, 0, 100));
      if (workflowListRequestRef.current !== requestVersion) return;
      setWorkflows(rows);
      const currentId = workflowIdRef.current;
      if (currentId && rows.some(item => String(item.workflowId) === currentId)) return;
      const nextId = currentId ? '' : (rows[0] ? String(rows[0].workflowId) : '');
      workflowIdRef.current = nextId;
      setWorkflowId(nextId);
    } catch (e) {
      if (workflowListRequestRef.current === requestVersion) setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load workflows.' });
    } finally {
      if (workflowListRequestRef.current === requestVersion) setLoading(false);
    }
  }, [houseId, setNotice]);
  useEffect(() => { void refreshDefinitions(); return () => { workflowListRequestRef.current += 1; }; }, [refreshDefinitions]);
  const loadRun = async (id = runId) => {
    if (!id) return;
    const requestVersion = ++runLoadRequestRef.current;
    setBusy(true);
    try {
      const value = await workflowApi.getRun(Number(id));
      const rows = pageItems(await workflowApi.runHistory(Number(id), 0, 50));
      if (runLoadRequestRef.current !== requestVersion) return;
      setRun(value); setHistory(rows); setRunId(id); setNotice(null);
    } catch (e) {
      if (runLoadRequestRef.current === requestVersion) setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load workflow run.' });
    } finally {
      if (runLoadRequestRef.current === requestVersion) setBusy(false);
    }
  };
  const createRun=async()=>{if(!workflowId||!robotId)return;setBusy(true);try{const value=await workflowApi.createRun(Number(workflowId),Number(robotId));setRun(value);setRunId(String(value.runId));setHistory([]);setNotice({ok:true,text:vi?'Đã tạo workflow run ở trạng thái chờ. Backend đã tạo snapshot và chưa gửi lệnh robot.':'Workflow run queued. The backend created a snapshot and has not dispatched robot commands.'});}catch(e){setNotice({ok:false,text:e instanceof Error?e.message:'Không tạo được workflow run.'});}finally{setBusy(false);}};
  const capability = async () => {
    if (!robotId) return;
    const requestVersion = ++capabilityRequestRef.current;
    await act(async () => {
      const value = await workflowApi.robotCapabilities(Number(robotId));
      if (capabilityRequestRef.current === requestVersion) setCaps(value);
    }, vi ? 'Đã tải capability của robot.' : 'Robot capabilities loaded.');
  };
  const action = async (actionType: 'start' | 'cancel' | 'reconcile') => {
    if (!run) return;
    const targetRunId = run.runId;
    setBusy(true);
    const ok = await act(() => workflowApi.runAction(targetRunId, actionType), vi ? 'Đã cập nhật trạng thái run.' : 'Run status updated.');
    if (ok) await loadRun(String(targetRunId));
    setBusy(false);
  };
  return <div className="mx-auto max-w-6xl p-5 sm:p-7"><PageHeading lang={lang} title={vi?'Chạy quy trình':'Workflow runs'} subtitle={vi?'Tạo, kiểm soát và tra cứu từng lần chạy quy trình trên robot.' : 'Create, control, and inspect individual workflow runs.'} onRefresh={()=>{void refreshDefinitions();void loadRun();}} loading={loading||busy}/><Notice value={notice}/><div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"><section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><h2 className="text-sm font-bold">{vi?'Tạo lần chạy':'Create a run'}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{vi?'Tạo run chỉ xếp hàng và chụp cấu hình. Bấm Bắt đầu mới chuyển trạng thái sang RUNNING; lệnh robot cần Gateway/robot executor hoạt động.':'Creating a run queues a snapshot only. Start changes it to RUNNING; robot commands require an active Gateway/executor.'}</p><label className="mt-4 block text-xs font-semibold text-slate-600">{vi?'Quy trình':'Workflow'}<select className={`${field} mt-1`} value={workflowId} onChange={e=>{workflowIdRef.current=e.target.value;setWorkflowId(e.target.value)}}><option value="">{vi?'Chọn quy trình':'Choose workflow'}</option>{workflows.map(w=><option key={w.workflowId} value={w.workflowId}>{w.name} · {w.status} · #{w.workflowId}</option>)}</select></label><div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2"><label className="text-xs font-semibold text-slate-600">Robot ID<input className={`${field} mt-1`} type="number" min="1" value={robotId} onChange={e=>setRobotId(e.target.value)}/></label><button className={`${secondary} mt-5`} disabled={!robotId} onClick={()=>void capability()}>{vi?'Khả năng robot':'Capabilities'}</button></div><button className={`${primary} mt-4 w-full`} disabled={busy||!workflowId||!robotId} onClick={()=>void createRun()}>{busy?<LoaderCircle className="h-4 w-4 animate-spin"/>:<Plus className="h-4 w-4"/>}{vi?'Tạo run':'Create run'}</button>{caps&&<details open className="mt-4 rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer text-xs font-semibold">{vi?'Capability':'Capabilities'} · {caps.catalogVersion}</summary><div className="mt-3 space-y-2">{Object.entries(caps.capabilities||{}).map(([group,actions])=><div key={group}><p className="text-[10px] font-bold text-slate-500">{group}</p><div className="mt-1 flex flex-wrap gap-1">{(actions as string[]).map(a=><span key={a} className="rounded bg-slate-100 px-2 py-1 text-[10px]">{a} · {caps.owners?.[a]||'—'}</span>)}</div></div>)}</div></details>}</section>
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><h2 className="text-sm font-bold">{vi?'Theo dõi một lần chạy':'Inspect a run'}</h2><div className="mt-3 flex gap-2"><input className={field} type="number" min="1" placeholder={vi?'Run ID':'Run ID'} value={runId} onChange={e=>setRunId(e.target.value)}/><button className={secondary} disabled={busy||!runId} onClick={()=>void loadRun()}><RefreshCw className="h-4 w-4"/>{vi?'Tải':'Load'}</button></div>{run&&<><div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3"><div><p className="text-sm font-bold">Run #{run.runId} <span className="ml-2 rounded bg-white px-2 py-1 text-[10px] ring-1 ring-slate-200">{run.status}</span></p><p className="mt-1 text-[10px] text-slate-500">Workflow #{run.workflowId} · Robot #{run.robotId}</p>{run.errorMessage&&<p className="mt-1 text-xs text-rose-600">{run.errorMessage}</p>}</div><div className="flex flex-wrap gap-2">{run.status==='QUEUED'&&<button className={primary} disabled={busy} onClick={()=>void action('start')}>{vi?'Bắt đầu':'Start'}</button>}{!['SUCCEEDED','FAILED','CANCELED'].includes(run.status)&&<><button className={secondary} disabled={busy} onClick={()=>void action('reconcile')}>{vi?'Đối soát':'Reconcile'}</button><button className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700" disabled={busy} onClick={()=>void action('cancel')}>{vi?'Hủy run':'Cancel'}</button></>}</div></div><div className="mt-4 space-y-2">{run.tasks?.map(task=><details key={task.taskRunId} className="rounded-lg border border-slate-200"><summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-xs"><span>Task #{task.workflowTaskId} <span className="text-slate-400">· {task.status}</span></span><ChevronDown className="h-4 w-4 text-slate-400"/></summary><div className="divide-y divide-slate-100 border-t border-slate-100">{task.steps?.map(step=><div key={step.stepRunId} className="flex items-center justify-between gap-2 px-3 py-2 text-[10px]"><span className="font-medium text-slate-700">{step.action} · #{step.stepRunId}</span><span className="text-slate-500">{step.status}{step.errorMessage?` · ${step.errorMessage}`:''}</span></div>)}</div></details>)}</div><div className="mt-5"><h3 className="mb-2 text-xs font-bold">{vi?'Lịch sử run':'Run history'}</h3>{history.length?<div className="max-h-52 space-y-2 overflow-auto">{history.map((h,i)=><div key={String(h.historyId||i)} className="flex justify-between gap-2 rounded bg-slate-50 p-2 text-[10px]"><span>{String(h.eventType||h.toStatus||'Event')} · {String(h.fromStatus||'')} {h.toStatus?`→ ${String(h.toStatus)}`:''}</span><time className="shrink-0 text-slate-400">{String(h.occurredAt||'')}</time></div>)}</div>:<p className="text-xs text-slate-400">{vi?'Chưa có lịch sử run.':'No run history.'}</p>}</div></>}</section></div></div>;
};

export const WorkflowEventsPanel: React.FC<Props> = ({ lang, houseId }) => {
  const vi=viOf(lang); const [connected,setConnected]=useState(false); const [error,setError]=useState(''); const [events,setEvents]=useState<Array<{id?:string;event?:string;data:string}>>([]); const [retry,setRetry]=useState(0); const lastEventIdRef=useRef('');
  useEffect(() => { lastEventIdRef.current = ''; setEvents([]); }, [houseId]);
  useEffect(()=>{if(!houseId)return;const controller=new AbortController();setConnected(false);setError('');workflowApi.streamEvents(houseId,controller.signal,event=>{if(controller.signal.aborted)return;setEvents(prev=>[event,...prev].slice(0,100));if(event.id)lastEventIdRef.current=event.id;},lastEventIdRef.current,()=>{if(!controller.signal.aborted)setConnected(true);}).then(()=>{if(!controller.signal.aborted)setConnected(false);}).catch(e=>{if(!controller.signal.aborted){setConnected(false);setError(e instanceof Error?e.message:'Connection failed');}});return()=>controller.abort();},[houseId,retry]);
  return <div className="mx-auto max-w-5xl p-5 sm:p-7"><PageHeading lang={lang} title={vi?'Sự kiện quy trình realtime':'Live workflow events'} subtitle={vi?'Theo dõi trạng thái workflow qua kết nối sự kiện của backend.' : 'Monitor workflow state changes over the backend event stream.'} onRefresh={()=>setRetry(x=>x+1)} loading={false}/><div className={`mb-4 flex items-center gap-2 rounded-lg border p-3 text-xs ${connected?'border-emerald-200 bg-emerald-50 text-emerald-800':'border-slate-200 bg-white text-slate-600'}`}><Radio className={`h-4 w-4 ${connected?'animate-pulse':''}`}/>{connected?(vi?'Đang nhận sự kiện realtime':'Receiving live events'):error||(vi?'Đang kết nối…':'Connecting…')}</div>{!houseId?<EmptyNotice lang={lang}/>:events.length?<div className="space-y-2">{events.map((event,i)=><article key={`${event.id||'x'}-${i}`} className="rounded-lg border border-slate-200 bg-white p-3"><div className="flex justify-between gap-3"><p className="text-xs font-semibold text-slate-800">{event.event||'workflow-event'}{event.id&&<span className="ml-2 font-mono text-[10px] text-slate-400">#{event.id}</span>}</p><Activity className="h-4 w-4 text-sky-600"/></div><pre className="mt-2 whitespace-pre-wrap break-all text-[10px] text-slate-500">{(() => {try{return JSON.stringify(JSON.parse(event.data),null,2);}catch{return event.data;}})()}</pre></article>)}</div>:<div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-xs text-slate-400">{vi?'Chưa có sự kiện mới. Sự kiện sẽ hiện ở đây khi workflow thay đổi trạng thái.':'No new events. Workflow state changes will appear here.'}</div>}</div>;
};

function StepEditorDialog({ draft, endpoints, zones, stepTypes, actions, pathPatterns, maxSpeedLimit, vi, saving, onChange, onClose, onSave }: { draft: StepEditorDraft; endpoints: EndpointView[]; zones: ZoneView[]; stepTypes: StepTypeCatalogItem[]; actions: StepTypeAction[]; pathPatterns: string[]; maxSpeedLimit: number; vi: boolean; saving: boolean; onChange: (draft: StepEditorDraft) => void; onClose: () => void; onSave: () => void }) {
  const isZone = draft.action === 'PATROL_ZONE';
  const selectedZone = zones.find(zone => zone.zoneKey === draft.zoneKey);
  const selectedAction = actions.find(action => action.action === draft.action);
  const fieldDefinition = (name: string) => selectedAction?.fields.find(item => item.name === name);
  const speedDefinition = fieldDefinition('max_speed');
  const patternDefinition = fieldDefinition('path_pattern');
  const coverageDefinition = fieldDefinition('coverage_required');
  const availablePatterns = patternDefinition?.allowedValues?.length ? patternDefinition.allowedValues : pathPatterns;
  const set = <K extends keyof StepEditorDraft>(key: K, value: StepEditorDraft[K]) => onChange({ ...draft, [key]: value });
  return <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-slate-950/40 p-4 backdrop-blur-[2px]" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !saving) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="step-editor-title" className="my-auto w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-950/20">
      <header className="flex items-start justify-between border-b border-slate-100 px-5 py-4"><div><h2 id="step-editor-title" className="text-base font-bold text-slate-900">{draft.stepId ? (vi ? 'Chỉnh sửa bước' : 'Edit step') : (vi ? 'Thêm bước workflow' : 'Add workflow step')}</h2><p className="mt-1 text-xs text-slate-500">{vi ? 'Loại bước và thông số được tải từ danh mục BE.' : 'Step types and parameters are loaded from the backend catalog.'}</p></div><button type="button" aria-label={vi ? 'Đóng' : 'Close'} onClick={onClose} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4"/></button></header>
      <div className="space-y-4 px-5 py-5">
        <label className="block text-xs font-semibold text-slate-700">{vi ? 'Tên bước' : 'Step name'}<input className={`${field} mt-1`} maxLength={255} value={draft.name} onChange={event => set('name', event.target.value)} placeholder={vi ? 'Ví dụ: Đi tới phòng khách' : 'Example: Go to living room'}/></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-slate-700">{vi ? 'Loại bước' : 'Step type'}<select className={`${field} mt-1`} value="NAVIGATE" disabled><option value="NAVIGATE">{stepTypes.find(item => item.stepType === 'NAVIGATE')?.displayName || 'NAVIGATE'} · NAVIGATE</option>{stepTypes.filter(item => item.stepType !== 'NAVIGATE').map(item => <option key={item.stepType} value={item.stepType} disabled>{item.displayName} · {item.stepType}</option>)}</select><span className="mt-1 block text-[10px] leading-4 text-slate-500">{vi ? 'Workflow v1 hiện chỉ cho phép tạo bước NAVIGATE.' : 'Workflow v1 currently supports NAVIGATE steps only.'}</span></label>
          <label className="block text-xs font-semibold text-slate-700">{vi ? 'Thao tác' : 'Action'}<select className={`${field} mt-1`} value={draft.action} disabled={saving || !actions.length} onChange={event => set('action', event.target.value as StepEditorDraft['action'])}>{actions.map(action => <option key={action.action} value={action.action}>{actionNames[action.action] || action.action} · {action.action}</option>)}</select><span className="mt-1 block text-[10px] leading-4 text-slate-500">{selectedAction?.description || (vi ? 'Tác vụ lấy từ danh mục BE.' : 'Action provided by the BE catalog.')}</span></label>
        </div>
        {selectedAction && <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[10px]"><span className="font-mono font-semibold text-slate-600">{selectedAction.owner}</span><span className={`rounded px-2 py-1 font-semibold ${selectedAction.executable ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{selectedAction.executable ? (vi ? 'Có handler BE' : 'BE handler available') : (vi ? 'Chưa có handler BE' : 'No BE handler')}</span><span className="text-slate-400">{vi ? 'Trạng thái handler không xác nhận robot đã kết nối.' : 'A handler does not confirm the robot is connected.'}</span></div>}
        {isZone ? <>
          <label className="block text-xs font-semibold text-slate-700">{vi ? 'Khu vực tuần tra' : 'Patrol zone'}<select className={`${field} mt-1`} value={draft.zoneKey} onChange={event => set('zoneKey', event.target.value)}><option value="">{vi ? 'Chọn khu vực trên bản đồ' : 'Choose a map zone'}</option>{zones.map(zone => <option key={zone.zoneId} value={zone.zoneKey}>{zone.name} · {zone.zoneKey}</option>)}</select></label>
          <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-700">{vi ? 'Kiểu đường đi' : 'Path pattern'}<select className={`${field} mt-1`} value={draft.pathPattern} onChange={event => set('pathPattern', event.target.value as StepEditorDraft['pathPattern'])}>{availablePatterns.map(pattern => <option key={pattern} value={pattern} disabled={pattern === 'WALL_FOLLOWING' && !selectedZone?.wallFollowingEnabled}>{pattern}{pattern === 'WALL_FOLLOWING' && !selectedZone?.wallFollowingEnabled ? (vi ? ' (không hỗ trợ trong vùng)' : ' (not enabled for this zone)') : ''}</option>)}</select></label><label className="text-xs font-semibold text-slate-700">{vi ? 'Mức bao phủ mục tiêu (%)' : 'Target coverage (%)'}<input className={`${field} mt-1`} type="number" min={coverageDefinition?.minimum ?? 1} max={coverageDefinition?.maximum ?? 100} step="1" value={draft.coverageRequired} onChange={event => set('coverageRequired', Number(event.target.value))}/></label></div>
        </> : <label className="block text-xs font-semibold text-slate-700">{vi ? (draft.action === 'DOCK' ? 'Điểm đỗ' : 'Điểm đến') : (draft.action === 'DOCK' ? 'Dock destination' : 'Destination')}<select className={`${field} mt-1`} value={draft.endpointKey} onChange={event => set('endpointKey', event.target.value)}><option value="">{vi ? 'Chọn điểm trên bản đồ' : 'Choose a map endpoint'}</option>{endpoints.map(endpoint => <option key={endpoint.endpointId} value={endpoint.endpointKey}>{endpoint.name} · {endpoint.endpointKey}</option>)}</select></label>}
        {speedDefinition && <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-700">{vi ? 'Tốc độ tối đa (m/s)' : 'Maximum speed (m/s)'}<input className={`${field} mt-1`} type="number" min={speedDefinition.minimum ?? 0.01} max={Math.min(speedDefinition.maximum ?? maxSpeedLimit, maxSpeedLimit)} step="0.01" value={draft.maxSpeed} onChange={event => set('maxSpeed', Number(event.target.value))}/><span className="mt-1 block text-[10px] text-slate-500">{vi ? `Giới hạn từ BE: ${Math.min(speedDefinition.maximum ?? maxSpeedLimit, maxSpeedLimit).toFixed(2)} m/s.` : `Backend limit: ${Math.min(speedDefinition.maximum ?? maxSpeedLimit, maxSpeedLimit).toFixed(2)} m/s.`}</span></label><label className="text-xs font-semibold text-slate-700">{vi ? 'Thời gian chờ tối đa (giây)' : 'Timeout (seconds)'}<input className={`${field} mt-1`} type="number" min="1" max="86400" step="1" value={draft.timeoutSeconds} onChange={event => set('timeoutSeconds', Number(event.target.value))}/></label></div>}
        <label className="block text-xs font-semibold text-slate-700">{vi ? 'Ghi chú (không bắt buộc)' : 'Description (optional)'}<input className={`${field} mt-1`} maxLength={2000} value={draft.description} onChange={event => set('description', event.target.value)}/></label>
        {draft.action !== 'MOVE_TO_POINT' && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-4 text-amber-900">{vi ? 'BE có thể lưu và kiểm tra cấu hình này, nhưng executor hiện chưa có handler để chạy action này.' : 'The backend can save and validate this definition, but its current executor has no handler for this action.'}</p>}
      </div>
      <footer className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4"><button type="button" className={secondary} disabled={saving} onClick={onClose}>{vi ? 'Hủy' : 'Cancel'}</button><button type="button" className={primary} disabled={saving || !selectedAction || !draft.name.trim() || (isZone ? !draft.zoneKey : !draft.endpointKey)} onClick={onSave}>{saving ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Save className="h-4 w-4"/>}{vi ? 'Lưu bước' : 'Save step'}</button></footer>
    </section>
  </div>;
}

function ParameterFields({ definitions, values, endpoints, zones, vi, onChange }: { definitions: Record<string, string>; values: Record<string, unknown>; endpoints: EndpointView[]; zones: ZoneView[]; vi: boolean; onChange: (key: string, value: unknown) => void }) {
  const keys = [...new Set([...Object.keys(definitions), ...Object.keys(values)])];
  if (!keys.length) return <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-500">{vi ? 'Phiên bản này không yêu cầu tham số bổ sung.' : 'This version has no additional parameters.'}</p>;
  return <div className="mt-3 grid gap-3 sm:grid-cols-2">{keys.map(key => {
    const type = definitions[key] || 'STRING'; const label = key.replace(/_/g, ' '); const value = values[key] ?? '';
    const select = (options: Array<{ value: string; label: string }>) => <select className={field} value={String(value)} onChange={event => onChange(key, event.target.value)}><option value="">{vi ? 'Chọn giá trị' : 'Choose a value'}</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>;
    return <label key={key} className="text-xs font-semibold text-slate-700">{label} <span className="font-normal text-slate-400">· {type}</span>{type === 'ENDPOINT_KEY' ? select(endpoints.map(endpoint => ({ value: endpoint.endpointKey, label: `${endpoint.name} · ${endpoint.endpointKey}` }))) : type === 'ZONE_KEY' ? select(zones.map(zone => ({ value: zone.zoneKey, label: `${zone.name} · ${zone.zoneKey}` }))) : type === 'BOOLEAN' ? <select className={`${field} mt-1`} value={String(value)} onChange={event => onChange(key, event.target.value === 'true')}><option value="true">{vi ? 'Có' : 'Yes'}</option><option value="false">{vi ? 'Không' : 'No'}</option></select> : <input className={`${field} mt-1`} type={type === 'INTEGER' || type === 'NUMBER' ? 'number' : 'text'} step={type === 'INTEGER' ? '1' : 'any'} value={String(value)} onChange={event => onChange(key, type === 'INTEGER' ? (event.target.value === '' ? '' : Number.parseInt(event.target.value, 10)) : type === 'NUMBER' ? (event.target.value === '' ? '' : Number(event.target.value)) : event.target.value)} />}</label>;
  })}</div>;
}

function PageHeading({lang,title,subtitle,onRefresh,loading,action}:{lang:Language;title:string;subtitle:string;onRefresh:()=>void;loading:boolean;action?:React.ReactNode}){return <header className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-sky-700">{viOf(lang)?'Điều phối nhiệm vụ':'MISSION COORDINATION'}</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{title}</h1><p className="mt-1 text-xs leading-5 text-slate-500">{subtitle}</p></div><div className="flex gap-2"><button className={secondary} onClick={onRefresh} disabled={loading}><RefreshCw className={`h-4 w-4 ${loading?'animate-spin':''}`}/>{viOf(lang)?'Làm mới':'Refresh'}</button>{action}</div></header>}
function EmptyNotice({lang}:{lang:Language}){return <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">{viOf(lang)?'Hãy chọn ngôi nhà trước để xem và quản lý dữ liệu điều phối.':'Select a home first to view and manage coordination data.'}</div>}
function Loading({lang}:{lang:Language}){return <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin"/>{viOf(lang)?'Đang tải…':'Loading…'}</div>}
function Pill({active,label}:{active:boolean;label:string}){return <span className={`rounded-md px-2 py-1 text-[10px] font-semibold ${active?'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-500'}`}>{active?<Check className="mr-1 inline h-3 w-3"/>:null}{label}</span>}
