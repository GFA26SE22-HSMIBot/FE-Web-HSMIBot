import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, AlertCircle, Archive, ArrowDown, ArrowUp, Bell, Bot, Camera, Check, CheckCircle2,
  ChevronDown, ChevronRight, Clock, Compass, Copy, Eye, FileText, GitBranch, Layers,
  LoaderCircle, MapPin, Navigation, PauseCircle, Pencil, Play, Plus, Radio, RefreshCw,
  Save, Search, ShieldAlert, ShieldCheck, Sparkles, Thermometer, Trash2, Volume2, X
} from 'lucide-react';
import { Language } from '../../../types';
import { useAppDialog } from '../../../components/ui/AppDialogProvider';
import {
  workflowApi, StepTypeAction, StepTypeCatalogItem, WorkflowBinding, WorkflowDefinition,
  WorkflowLibraryVersion, WorkflowRun, WorkflowStep, WorkflowStepWrite, WorkflowTask,
  WorkflowTaskWrite, WorkflowWrite
} from '../../../services/workflowApi';
import { EndpointView, ZoneView, mappingApi } from '../../../services/mappingApi';

type Props = { lang: Language; houseId?: number; isOwner?: boolean };
const viOf = (lang: Language) => lang === 'vi';

// ============================================================================
// TOAST NOTIFICATION SYSTEM
// ============================================================================
export type ToastItem = {
  id: number;
  ok: boolean;
  text: string;
};

export function useNotice() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counterRef = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts(prev => prev.filter(item => item.id !== id));
  }, []);

  const setNotice = useCallback((value: { ok: boolean; text: string } | null) => {
    if (!value) return;
    const id = ++counterRef.current;
    setToasts(prev => [...prev.slice(-3), { id, ok: value.ok, text: value.text }]);
    window.setTimeout(() => {
      setToasts(prev => prev.filter(item => item.id !== id));
    }, 4000);
  }, []);

  const act = useCallback(async (fn: () => Promise<unknown>, success: string) => {
    try {
      await fn();
      setNotice({ ok: true, text: success });
      return true;
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Có lỗi xảy ra.' });
      return false;
    }
  }, [setNotice]);

  return { toasts, dismiss, setNotice, act };
}

export function ToastViewport({ toasts, onDismiss, vi }: { toasts: ToastItem[]; onDismiss: (id: number) => void; vi: boolean }) {
  if (!toasts.length) return null;
  return (
    <div
      className="pointer-events-none fixed bottom-5 right-5 z-[180] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map(toast => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-xl shadow-slate-900/10 backdrop-blur-md transition-all duration-200 ${
            toast.ok
              ? 'border-emerald-200/90 bg-white/95 text-slate-800 ring-1 ring-emerald-500/10'
              : 'border-rose-200/90 bg-white/95 text-slate-800 ring-1 ring-rose-500/10'
          }`}
        >
          <span
            className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
              toast.ok ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
            }`}
          >
            {toast.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className={`text-xs font-bold ${toast.ok ? 'text-emerald-900' : 'text-rose-900'}`}>
              {toast.ok ? (vi ? 'Thao tác thành công' : 'Success') : (vi ? 'Thao tác thất bại' : 'Action failed')}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{toast.text}</p>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label={vi ? 'Đóng thông báo' : 'Dismiss notification'}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

// ============================================================================
// SHARED STYLES & HELPERS
// ============================================================================
const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-sky-600/15 transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50';
const secondary = 'inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-50';
const field = 'h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10';

function pageItems<T>(page: { items?: T[]; content?: T[] } | null) {
  return page?.items || page?.content || [];
}

function parameterDefinitions(version?: WorkflowLibraryVersion) {
  return version?.definitionDocument?.parameters || {};
}

function parameterValues(
  definitions: Record<string, string>,
  endpoints: EndpointView[],
  zones: ZoneView[],
  existing: Record<string, unknown> = {}
) {
  return Object.fromEntries(
    Object.entries(definitions).map(([key, type]) => [
      key,
      existing[key] ??
        (type === 'ENDPOINT_KEY'
          ? endpoints[0]?.endpointKey || ''
          : type === 'ZONE_KEY'
            ? zones[0]?.zoneKey || ''
            : type === 'BOOLEAN'
              ? false
              : type === 'INTEGER' || type === 'NUMBER'
                ? 0
                : '')
    ])
  );
}

const emptyWorkflow: WorkflowWrite = {
  name: '',
  description: '',
  workflowType: 'PATROL',
  template: false,
  variableContract: {}
};

type StepEditorDraft = {
  taskId: number;
  stepId?: number;
  name: string;
  description: string;
  stepType: 'NAVIGATE' | 'CONDITION' | 'SENSE_AND_DETECT' | 'EXECUTE_ACTION' | 'NOTIFY';
  action:
    | 'MOVE_TO_POINT'
    | 'PATROL_ZONE'
    | 'DOCK'
    | 'WAIT'
    | 'CHECK_IF'
    | 'READ_ENVIRONMENT'
    | 'ANALYZE_VISION'
    | 'PLAY_AUDIO'
    | 'CAPTURE_MEDIA'
    | 'RECEIVE_COMMAND'
    | 'LOG_EVENT'
    | 'PUSH_ALERT';
  endpointKey: string;
  zoneKey: string;
  pathPattern: 'ZIGZAG' | 'WALL_FOLLOWING';
  coverageRequired: number;
  maxSpeed: number;
  timeoutSeconds: number;
  retryCount: number;
  retryDelaySeconds: number;
  // CONDITION / WAIT
  waitDurationSeconds: number;
  // CONDITION / CHECK_IF
  leftOperand: string;
  operator: 'EQ' | 'NE' | 'GT' | 'GTE' | 'LT' | 'LTE' | 'IN' | 'NOT_IN';
  rightOperand: string;
  onTrue: string;
  onFalse: string;
  // SENSE_AND_DETECT / READ_ENVIRONMENT
  sensors: string[];
  envDurationSeconds: number;
  sampleIntervalMs: number;
  // SENSE_AND_DETECT / ANALYZE_VISION
  visionMode: 'PERSON_DETECTION' | 'FACE_DETECTION' | 'FACE_RECOGNITION' | 'MOTION';
  minConfidence: number;
  maxAgeSeconds: number;
  // EXECUTE_ACTION / PLAY_AUDIO
  audioMode: 'TTS' | 'SIREN';
  audioContent: string;
  // EXECUTE_ACTION / CAPTURE_MEDIA
  captureMode: 'SNAPSHOT' | 'VIDEO';
  captureDurationSeconds: number;
  // NOTIFY / LOG_EVENT
  eventType: string;
  eventTitle: string;
  eventDescription: string;
  // NOTIFY / PUSH_ALERT
  alertType: string;
  alertTitle: string;
  alertMessage: string;
  severity: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'WARNING' | 'CRITICAL';
};

const newStepDraft = (taskId: number, endpointKey = ''): StepEditorDraft => ({
  taskId,
  name: '',
  description: '',
  stepType: 'NAVIGATE',
  action: 'MOVE_TO_POINT',
  endpointKey,
  zoneKey: '',
  pathPattern: 'ZIGZAG',
  coverageRequired: 80,
  maxSpeed: 0.15,
  timeoutSeconds: 90,
  retryCount: 0,
  retryDelaySeconds: 0,
  waitDurationSeconds: 1,
  leftOperand: 'detected',
  operator: 'EQ',
  rightOperand: 'true',
  onTrue: 'CONTINUE',
  onFalse: 'CONTINUE',
  sensors: ['SMOKE', 'TEMPERATURE', 'HUMIDITY', 'AIR_QUALITY'],
  envDurationSeconds: 5,
  sampleIntervalMs: 500,
  visionMode: 'PERSON_DETECTION',
  minConfidence: 0.6,
  maxAgeSeconds: 3,
  audioMode: 'TTS',
  audioContent: 'Robot đã đến điểm kiểm tra.',
  captureMode: 'SNAPSHOT',
  captureDurationSeconds: 5,
  eventType: 'PATROL_CHECKPOINT',
  eventTitle: 'Hoàn tất kiểm tra điểm tuần tra',
  eventDescription: 'Robot đã hoàn tất kiểm tra tại điểm tuần tra.',
  alertType: 'SECURITY_INTRUSION',
  alertTitle: 'Cảnh báo an ninh từ Robot',
  alertMessage: 'Phát hiện dấu hiệu bất thường tại khu vực tuần tra.',
  severity: 'WARNING'
});

const actionNames: Record<string, string> = {
  MOVE_TO_POINT: 'Đi đến điểm',
  PATROL_ZONE: 'Tuần tra khu vực',
  DOCK: 'Đi về vị trí đỗ',
  READ_ENVIRONMENT: 'Đọc cảm biến môi trường',
  ANALYZE_VISION: 'Phân tích hình ảnh AI',
  CHECK_IF: 'Kiểm tra điều kiện',
  WAIT: 'Chờ theo thời gian',
  CAPTURE_MEDIA: 'Chụp ảnh / Ghi hình',
  PLAY_AUDIO: 'Phát âm thanh / Giọng nói TTS',
  RECEIVE_COMMAND: 'Nhận lệnh điều khiển',
  PUSH_ALERT: 'Gửi cảnh báo sự cố',
  LOG_EVENT: 'Ghi nhận sự kiện'
};

const workflowTypeLabels: Record<string, { vi: string; en: string; color: string }> = {
  PATROL: { vi: 'Tuần tra', en: 'Patrol', color: 'bg-sky-50 text-sky-700 ring-sky-200/70' },
  NAVIGATION: { vi: 'Điều hướng', en: 'Navigation', color: 'bg-indigo-50 text-indigo-700 ring-indigo-200/70' },
  INSPECTION: { vi: 'Kiểm tra', en: 'Inspection', color: 'bg-teal-50 text-teal-700 ring-teal-200/70' },
  SECURITY_FIRE_PATROL: { vi: 'An ninh & PCCC', en: 'Security & Fire', color: 'bg-amber-50 text-amber-700 ring-amber-200/70' }
};

const statusConfig: Record<string, { vi: string; en: string; badgeClass: string; dotClass: string }> = {
  DRAFT: {
    vi: 'Bản nháp',
    en: 'Draft',
    badgeClass: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/80',
    dotClass: 'bg-amber-500'
  },
  ACTIVE: {
    vi: 'Đang hoạt động',
    en: 'Active',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/80',
    dotClass: 'bg-emerald-500 animate-pulse'
  },
  INACTIVE: {
    vi: 'Ngừng hoạt động',
    en: 'Inactive',
    badgeClass: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200',
    dotClass: 'bg-slate-400'
  },
  ARCHIVED: {
    vi: 'Đã lưu trữ',
    en: 'Archived',
    badgeClass: 'bg-slate-100 text-slate-500 ring-1 ring-inset ring-slate-200/80',
    dotClass: 'bg-slate-400'
  }
};

const taskTypeLabels: Record<string, { vi: string; en: string }> = {
  PATROL: { vi: 'Tuần tra', en: 'Patrol' },
  SEQUENCE: { vi: 'Tuần tự', en: 'Sequence' },
  SENSE_AND_DETECT: { vi: 'Cảm biến & Phát hiện', en: 'Sense & Detect' },
  INCIDENT_RESPONSE: { vi: 'Ứng phó sự cố', en: 'Incident Response' },
  COMPLETION: { vi: 'Hoàn tất', en: 'Completion' }
};

function getStepVisualMeta(stepType: string, action: string) {
  if (stepType === 'NAVIGATE') {
    return {
      icon: action === 'PATROL_ZONE' ? Compass : action === 'DOCK' ? Bot : Navigation,
      bg: 'bg-sky-50 text-sky-600 ring-sky-200/60',
      badge: 'bg-sky-50/80 text-sky-700 border-sky-200/60'
    };
  }
  if (stepType === 'SENSE_AND_DETECT') {
    return {
      icon: action === 'ANALYZE_VISION' ? Eye : Thermometer,
      bg: 'bg-teal-50 text-teal-600 ring-teal-200/60',
      badge: 'bg-teal-50/80 text-teal-700 border-teal-200/60'
    };
  }
  if (stepType === 'CONDITION') {
    return {
      icon: action === 'WAIT' ? Clock : GitBranch,
      bg: 'bg-amber-50 text-amber-600 ring-amber-200/60',
      badge: 'bg-amber-50/80 text-amber-700 border-amber-200/60'
    };
  }
  if (stepType === 'EXECUTE_ACTION') {
    return {
      icon: action === 'PLAY_AUDIO' ? Volume2 : Camera,
      bg: 'bg-violet-50 text-violet-600 ring-violet-200/60',
      badge: 'bg-violet-50/80 text-violet-700 border-violet-200/60'
    };
  }
  if (stepType === 'NOTIFY') {
    return {
      icon: action === 'PUSH_ALERT' ? Bell : FileText,
      bg: 'bg-rose-50 text-rose-600 ring-rose-200/60',
      badge: 'bg-rose-50/80 text-rose-700 border-rose-200/60'
    };
  }
  return {
    icon: Layers,
    bg: 'bg-slate-100 text-slate-600 ring-slate-200',
    badge: 'bg-slate-100 text-slate-700 border-slate-200'
  };
}

function getStepChips(
  step: WorkflowDefinition['tasks'][number]['steps'][number],
  endpoints: EndpointView[],
  zones: ZoneView[],
  vi: boolean
): Array<{ label: string; highlight?: boolean }> {
  const c = step.staticConfig || {};
  const key = String(c.endpointKey || c.endpoint_id || c.dockEndpointKey || c.dock_endpoint_id || c.zoneKey || c.zone_id || '');
  const target = endpoints.find(item => item.endpointKey === key)?.name || zones.find(item => item.zoneKey === key)?.name || key;
  const maxSpeed = c.maxSpeed ?? c.max_speed;
  const chips: Array<{ label: string; highlight?: boolean }> = [];

  if (step.action === 'PATROL_ZONE') {
    chips.push({ label: `📍 ${target || (vi ? 'Chưa chọn Zone' : 'No zone selected')}`, highlight: true });
    chips.push({ label: `${vi ? 'Kiểu đi' : 'Pattern'}: ${String(c.pathPattern || c.path_pattern || 'ZIGZAG')}` });
    chips.push({ label: `${vi ? 'Bao phủ' : 'Coverage'}: ${String(c.coverageRequired ?? c.coverage_required ?? 80)}%` });
    if (maxSpeed != null) chips.push({ label: `${vi ? 'Tối đa' : 'Max'} ${String(maxSpeed)} m/s` });
    return chips;
  }
  if (step.action === 'MOVE_TO_POINT' || step.action === 'DOCK') {
    chips.push({ label: `📍 ${target || (vi ? 'Chưa chọn điểm' : 'No destination')}`, highlight: true });
    if (maxSpeed != null) chips.push({ label: `${vi ? 'Tối đa' : 'Max'} ${String(maxSpeed)} m/s` });
    return chips;
  }
  if (step.action === 'READ_ENVIRONMENT') {
    const sensors = Array.isArray(c.sensors) ? c.sensors.join(', ') : '—';
    chips.push({ label: `${vi ? 'Cảm biến' : 'Sensors'}: ${sensors}`, highlight: true });
    chips.push({ label: `${vi ? 'Thời lượng' : 'Duration'}: ${String(c.durationSeconds ?? c.duration_seconds ?? 5)}s` });
    return chips;
  }
  if (step.action === 'CHECK_IF') {
    chips.push({
      label: `${vi ? 'Nếu' : 'If'}: ${String(c.leftOperand || c.left_operand || '—')} ${String(c.operator || '')} ${String(c.rightOperand ?? c.right_operand ?? '')}`,
      highlight: true
    });
    return chips;
  }
  if (step.action === 'ANALYZE_VISION') {
    chips.push({ label: `${vi ? 'Chế độ AI' : 'Vision mode'}: ${String(c.mode || '—')}`, highlight: true });
    return chips;
  }
  if (step.action === 'CAPTURE_MEDIA') {
    chips.push({ label: `${vi ? 'Chế độ ghi hình' : 'Capture mode'}: ${String(c.mode || '—')}`, highlight: true });
    return chips;
  }
  if (step.action === 'PLAY_AUDIO') {
    chips.push({ label: `${vi ? 'Âm thanh' : 'Audio'}: ${String(c.mode || '—')}`, highlight: true });
    return chips;
  }
  if (step.action === 'PUSH_ALERT') {
    chips.push({ label: `${String(c.severity || 'INFO')}`, highlight: true });
    chips.push({ label: String(c.message || c.alertType || c.alert_type || (vi ? 'Chưa có nội dung' : 'No message')) });
    return chips;
  }
  if (step.action === 'LOG_EVENT') {
    chips.push({ label: `${vi ? 'Sự kiện' : 'Event'}: ${String(c.eventType || c.event_type || '—')}`, highlight: true });
    return chips;
  }
  if (step.description) {
    chips.push({ label: step.description });
  }
  return chips;
}

function StatusBadge({ status, vi }: { status: string; vi: boolean }) {
  const cfg = statusConfig[status] || {
    vi: status,
    en: status,
    badgeClass: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200',
    dotClass: 'bg-slate-400'
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cfg.badgeClass}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
      {vi ? cfg.vi : cfg.en}
    </span>
  );
}

// ============================================================================
// 1. WORKFLOW DEFINITIONS PANEL
// ============================================================================
export const WorkflowDefinitionsPanel: React.FC<Props> = ({ lang, houseId, isOwner }) => {
  const vi = viOf(lang);
  const { toasts, dismiss, setNotice, act } = useNotice();
  const { confirm, prompt } = useAppDialog();

  const [items, setItems] = useState<WorkflowDefinition[]>([]);
  const [selected, setSelected] = useState<WorkflowDefinition | null>(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState<WorkflowWrite>(emptyWorkflow);
  const [editingWorkflowTarget, setEditingWorkflowTarget] = useState<'new' | 'edit' | null>(null);
  const [savingWorkflow, setSavingWorkflow] = useState(false);
  const [capabilities, setCapabilities] = useState<Record<string, unknown> | null>(null);
  const [validation, setValidation] = useState<{ valid: boolean; issues: Array<{ path: string; code: string; message: string }> | null } | null>(null);

  // Sidebar search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'ACTIVE' | 'ARCHIVED'>('ALL');

  const selectedIdRef = useRef<number | null>(null);
  const selectionVersionRef = useRef(0);
  const refreshVersionRef = useRef(0);
  const saveWorkflowInFlightRef = useRef(false);
  const createSampleInFlightRef = useRef(false);
  const reorderInFlightRef = useRef(false);
  const [pendingReorder, setPendingReorder] = useState<string | null>(null);

  const [endpoints, setEndpoints] = useState<EndpointView[]>([]);
  const [zones, setZones] = useState<ZoneView[]>([]);
  const [resourceNotice, setResourceNotice] = useState('');
  const [stepDraft, setStepDraft] = useState<StepEditorDraft | null>(null);
  const [savingStep, setSavingStep] = useState(false);

  const [stepTypes, setStepTypes] = useState<StepTypeCatalogItem[]>([]);
  const [navigateStepType, setNavigateStepType] = useState<StepTypeCatalogItem | null>(null);
  const [stepCatalogLoading, setStepCatalogLoading] = useState(true);
  const [stepCatalogError, setStepCatalogError] = useState('');

  const selectWorkflow = useCallback(async (workflow: WorkflowDefinition) => {
    const selectionVersion = ++selectionVersionRef.current;
    selectedIdRef.current = workflow.workflowId;
    setSelected(workflow);
    setValidation(null);
    if (!houseId) return;
    try {
      const detail = await workflowApi.get(houseId, workflow.workflowId);
      if (selectionVersionRef.current === selectionVersion && selectedIdRef.current === workflow.workflowId) {
        setSelected(detail);
      }
    } catch (e) {
      if (selectionVersionRef.current === selectionVersion) {
        setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load workflow details.' });
      }
    }
  }, [houseId, setNotice]);

  const startNewWorkflow = () => {
    setForm(emptyWorkflow);
    setEditingWorkflowTarget('new');
  };

  const openEditWorkflowModal = () => {
    if (!selected) return;
    setForm({
      name: selected.name,
      description: selected.description || '',
      workflowType: selected.workflowType,
      template: selected.template,
      variableContract: selected.variableContract || {}
    });
    setEditingWorkflowTarget('edit');
  };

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
      if (
        refreshVersionRef.current === requestVersion &&
        selectionVersionRef.current === selectionVersion &&
        selectedIdRef.current === match.workflowId
      ) {
        setSelected(detail);
      }
    } catch (e) {
      if (refreshVersionRef.current === requestVersion) {
        setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load workflows.' });
      }
    } finally {
      if (refreshVersionRef.current === requestVersion) setLoading(false);
    }
  }, [houseId, setNotice]);

  useEffect(() => {
    let current = true;
    void refresh();
    workflowApi.capabilities().then(value => { if (current) setCapabilities(value); }).catch(() => { if (current) setCapabilities(null); });
    return () => {
      current = false;
      refreshVersionRef.current += 1;
    };
  }, [refresh]);

  const loadStepCatalog = useCallback(async () => {
    setStepCatalogLoading(true);
    setStepCatalogError('');
    try {
      const catalog = await workflowApi.stepTypes();
      const detailed = await Promise.all(
        catalog.map(item => workflowApi.stepType(item.stepType).catch(() => item))
      );
      setStepTypes(detailed);
      const navigation = detailed.find(item => item.stepType === 'NAVIGATE');
      if (!navigation) throw new Error(vi ? 'BE chưa khai báo loại bước NAVIGATE.' : 'The backend does not provide the NAVIGATE step type.');
      setNavigateStepType(navigation);
    } catch (error) {
      setStepCatalogError(error instanceof Error ? error.message : (vi ? 'Không tải được danh mục loại bước từ BE.' : 'Could not load step types from the backend.'));
    } finally {
      setStepCatalogLoading(false);
    }
  }, [vi]);

  useEffect(() => { void loadStepCatalog(); }, [loadStepCatalog]);

  useEffect(() => {
    if (!houseId) {
      setEndpoints([]);
      setZones([]);
      return;
    }
    let current = true;
    mappingApi.getMap(houseId).then(async map => {
      const [nextEndpoints, nextZones] = await Promise.all([
        mappingApi.listEndpoints(map.mapId),
        mappingApi.listZones(map.mapId)
      ]);
      if (!current) return;
      setEndpoints(nextEndpoints.filter(item => item.endpointKey));
      setZones(nextZones.filter(item => item.zoneKey));
      setResourceNotice('');
    }).catch(error => {
      if (current) {
        setResourceNotice(error instanceof Error ? error.message : (vi ? 'Không tải được điểm đến trên bản đồ.' : 'Could not load map destinations.'));
      }
    });
    return () => { current = false; };
  }, [houseId, vi]);

  const editable = isOwner && selected?.status === 'DRAFT';
  const navigateCapability = capabilities?.navigate as { actions?: string[]; pathPatterns?: string[]; maxSpeedMps?: number } | undefined;
  const navigationActions = (navigateStepType?.actions || []).filter(action => action.action in actionNames);
  const actionCatalog = Array.isArray(capabilities?.actions) ? capabilities.actions as Array<{ type?: string; action?: string; executable?: boolean }> : [];
  const executableNavigation = actionCatalog.filter(item => item.type === 'NAVIGATE' && item.executable).map(item => item.action);
  const maxSpeedLimit = navigateCapability?.maxSpeedMps || 0.2;

  const filteredItems = useMemo(() => {
    return items.filter(w => {
      if (statusFilter !== 'ALL' && w.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          w.name.toLowerCase().includes(q) ||
          String(w.workflowId).includes(q) ||
          (w.workflowType || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, statusFilter, searchQuery]);

  const totalStepsCount = useMemo(() => {
    if (!selected?.tasks) return 0;
    return selected.tasks.reduce((sum, task) => sum + (task.steps?.length || 0), 0);
  }, [selected]);

  const saveWorkflow = async () => {
    if (!houseId || !form.name.trim() || saveWorkflowInFlightRef.current) return;
    saveWorkflowInFlightRef.current = true;
    setSavingWorkflow(true);
    try {
      if (editingWorkflowTarget === 'edit' && selected) {
        const ok = await act(
          () => workflowApi.update(houseId, selected.workflowId, form),
          vi ? 'Đã lưu thông tin quy trình.' : 'Workflow details saved.'
        );
        if (ok) {
          setEditingWorkflowTarget(null);
          await refresh(selected.workflowId);
        }
      } else {
        let createdId: number | undefined;
        const ok = await act(async () => {
          const created = await workflowApi.create(houseId, form);
          createdId = created.workflowId;
        }, vi ? 'Đã tạo quy trình nháp mới.' : 'Draft workflow created.');
        if (ok) {
          setEditingWorkflowTarget(null);
          if (createdId) selectedIdRef.current = createdId;
          await refresh(createdId);
        }
      }
    } finally {
      saveWorkflowInFlightRef.current = false;
      setSavingWorkflow(false);
    }
  };

  const createSample = async () => {
    if (!houseId || !isOwner || createSampleInFlightRef.current) return;
    createSampleInFlightRef.current = true;
    const selectionAtStart = selectionVersionRef.current;
    setLoading(true);
    let workflowId: number | null = null;
    const createdTaskIds: number[] = [];
    try {
      const existingSample = items.find(item => item.name.startsWith('Flow 1 —'));
      if (existingSample) {
        selectedIdRef.current = existingSample.workflowId;
        setNotice({
          ok: true,
          text: vi
            ? 'Bản nháp Flow 1 đã có sẵn trong nhà này; đã mở bản hiện có.'
            : 'The Flow 1 draft already exists for this house; reopened it.'
        });
        await refresh(existingSample.workflowId);
        return;
      }
      let sampleZoneKey = 'ZONE_TO_CONFIGURE';
      try {
        const map = await mappingApi.getMap(houseId);
        const availableZones = await mappingApi.listZones(map.mapId);
        sampleZoneKey = availableZones[0]?.zoneKey || sampleZoneKey;
      } catch {
        /* Keep placeholder when house has no map yet */
      }
      const zoneSetupNote = sampleZoneKey === 'ZONE_TO_CONFIGURE'
        ? (vi ? 'Chưa có zone trên bản đồ; cần thay ZONE_TO_CONFIGURE bằng zone thật.' : 'No map zone is available; replace ZONE_TO_CONFIGURE with a real zone.')
        : (vi ? `Mẫu đang tham chiếu zone ${sampleZoneKey}.` : `The sample references zone ${sampleZoneKey}.`);
      const workflow = await workflowApi.create(houseId, {
        name: vi ? 'Flow 1 — Tuần tra an ninh & cháy (mẫu UI)' : 'Flow 1 — Full House Security & Fire Patrol (UI sample)',
        description: vi
          ? `Bản nháp UI theo Flow 1 trong mẫu BE: tuần tra Zone, đọc cảm biến, kiểm tra cháy/người lạ và ghi cảnh báo. ${zoneSetupNote} Seed BE vẫn là DRAFT vì runtime chưa hỗ trợ luồng nhánh/lặp; workflow này chưa thể kích hoạt hoặc gửi lệnh robot.`
          : `UI draft based on the BE Flow 1 sample: patrol zones, read sensors, check for fire/unknown people, and log alerts. ${zoneSetupNote} The BE seed remains DRAFT because branching/loops are not supported by the runtime; this workflow cannot be activated or command a robot.`,
        workflowType: 'SECURITY_FIRE_PATROL',
        template: false,
        variableContract: { patrolZone: sampleZoneKey }
      });
      workflowId = workflow.workflowId;
      const sampleTasks = [
        {
          name: vi ? 'Tuần tra từng khu vực' : 'Patrol each zone',
          taskType: 'PATROL',
          description: vi ? 'Di chuyển tuần tra theo mẫu zigzag trong từng Zone.' : 'Navigate a zigzag patrol path in each zone.',
          steps: [{
            name: vi ? 'Tuần tra Zone' : 'Patrol zone',
            stepType: 'NAVIGATE',
            action: 'PATROL_ZONE',
            description: zoneSetupNote,
            timeoutSeconds: 900,
            retryCount: 1,
            retryDelaySeconds: 5,
            status: 'ENABLED' as const,
            staticConfig: { schemaVersion: 1, zoneKey: sampleZoneKey, pathPattern: 'ZIGZAG', coverageRequired: 100, maxSpeed: 0.15 },
            inputContract: {},
            outputMapping: {}
          }]
        },
        {
          name: vi ? 'Kiểm tra môi trường' : 'Inspect environment',
          taskType: 'SENSE_AND_DETECT',
          description: vi ? 'Đọc cảm biến khói và nhiệt độ trong khu vực.' : 'Read smoke and temperature sensors in the area.',
          steps: [{
            name: vi ? 'Đọc cảm biến' : 'Read environment sensors',
            stepType: 'SENSE_AND_DETECT',
            action: 'READ_ENVIRONMENT',
            description: '',
            timeoutSeconds: 60,
            retryCount: 1,
            retryDelaySeconds: 3,
            status: 'ENABLED' as const,
            staticConfig: { schemaVersion: 1, sensors: ['SMOKE', 'TEMPERATURE'], durationSeconds: 5, sampleIntervalMs: 500 },
            inputContract: {},
            outputMapping: {}
          }]
        },
        {
          name: vi ? 'Xử lý dấu hiệu bất thường' : 'Handle detected incidents',
          taskType: 'INCIDENT_RESPONSE',
          description: vi ? 'Các bước minh họa trong Flow 1; điều kiện phân nhánh cần runtime hỗ trợ.' : 'Flow 1 illustration; conditional branching requires runtime support.',
          steps: [
            {
              name: vi ? 'Kiểm tra dấu hiệu cháy' : 'Check for fire',
              stepType: 'CONDITION',
              action: 'CHECK_IF',
              description: '',
              timeoutSeconds: 10,
              retryCount: 0,
              retryDelaySeconds: 0,
              status: 'ENABLED' as const,
              staticConfig: { schemaVersion: 1, leftOperand: 'fireDetected', operator: 'EQ', rightOperand: true, onTrue: 'Capture fire evidence', onFalse: 'Check unknown person' },
              inputContract: {},
              outputMapping: {}
            },
            {
              name: vi ? 'Chụp bằng chứng' : 'Capture evidence',
              stepType: 'EXECUTE_ACTION',
              action: 'CAPTURE_MEDIA',
              description: '',
              timeoutSeconds: 45,
              retryCount: 1,
              retryDelaySeconds: 3,
              status: 'ENABLED' as const,
              staticConfig: { schemaVersion: 1, mode: 'SNAPSHOT' },
              inputContract: {},
              outputMapping: {}
            },
            {
              name: vi ? 'Phát thông báo TTS' : 'Speak alert',
              stepType: 'EXECUTE_ACTION',
              action: 'PLAY_AUDIO',
              description: '',
              timeoutSeconds: 30,
              retryCount: 0,
              retryDelaySeconds: 0,
              status: 'ENABLED' as const,
              staticConfig: { schemaVersion: 1, mode: 'TTS', content: vi ? 'Phát hiện dấu hiệu bất thường, vui lòng kiểm tra.' : 'Incident detected, please inspect.' },
              inputContract: {},
              outputMapping: {}
            },
            {
              name: vi ? 'Ghi cảnh báo sự cố' : 'Log incident alert',
              stepType: 'NOTIFY',
              action: 'PUSH_ALERT',
              description: '',
              timeoutSeconds: 30,
              retryCount: 1,
              retryDelaySeconds: 3,
              status: 'ENABLED' as const,
              staticConfig: { schemaVersion: 1, alertType: 'FIRE_OR_INTRUDER', severity: 'CRITICAL', message: vi ? 'Phát hiện dấu hiệu cần kiểm tra.' : 'An incident requires attention.' },
              inputContract: {},
              outputMapping: {}
            }
          ]
        },
        {
          name: vi ? 'Kết thúc vòng tuần tra' : 'Complete patrol cycle',
          taskType: 'COMPLETION',
          description: vi ? 'Ghi nhận hoàn tất vòng kiểm tra.' : 'Record completion of the inspection cycle.',
          steps: [{
            name: vi ? 'Ghi sự kiện hoàn tất' : 'Log completion event',
            stepType: 'NOTIFY',
            action: 'LOG_EVENT',
            description: '',
            timeoutSeconds: 15,
            retryCount: 0,
            retryDelaySeconds: 0,
            status: 'ENABLED' as const,
            staticConfig: { schemaVersion: 1, eventType: 'ALL_ZONES_COMPLETE', severity: 'INFO', description: vi ? 'Đã hoàn tất vòng kiểm tra.' : 'Patrol inspection cycle completed.' },
            inputContract: {},
            outputMapping: {}
          }]
        }
      ];
      for (const sampleTask of sampleTasks) {
        const task = await workflowApi.addTask(houseId, workflowId, {
          name: sampleTask.name,
          taskType: sampleTask.taskType,
          description: sampleTask.description,
          required: true,
          status: 'ENABLED'
        });
        createdTaskIds.push(task.taskId);
        for (const step of sampleTask.steps) {
          await workflowApi.addStep(houseId, workflowId, task.taskId, step);
        }
      }
      setNotice({
        ok: true,
        text: vi
          ? `Đã tạo bản nháp Flow 1 từ mẫu BE với 4 công việc và 7 bước.`
          : `Created Flow 1 sample draft with 4 tasks and 7 steps.`
      });
      if (selectionVersionRef.current === selectionAtStart) {
        selectedIdRef.current = workflowId;
        await refresh(workflowId);
      } else {
        await refresh();
      }
    } catch (e) {
      if (workflowId !== null) {
        try {
          for (const taskId of createdTaskIds.reverse()) await workflowApi.deleteTask(houseId, workflowId, taskId);
          await workflowApi.remove(houseId, workflowId);
        } catch {
          /* keep partial draft if cleanup is blocked */
        }
      }
      setNotice({
        ok: false,
        text: e instanceof Error ? e.message : (vi ? 'Không thể tạo workflow mẫu.' : 'Could not create the sample workflow.')
      });
      await refresh();
    } finally {
      createSampleInFlightRef.current = false;
      setLoading(false);
    }
  };

  const createRunnableSample = async () => {
    if (!houseId || !isOwner || createSampleInFlightRef.current) return;
    createSampleInFlightRef.current = true;
    const selectionAtStart = selectionVersionRef.current;
    setLoading(true);
    let workflowId: number | null = null;
    const createdTaskIds: number[] = [];
    try {
      let targetEndpointKey = endpoints[0]?.endpointKey || '';
      if (!targetEndpointKey) {
        try {
          const map = await mappingApi.getMap(houseId);
          const eps = await mappingApi.listEndpoints(map.mapId);
          targetEndpointKey = eps.find(e => e.endpointKey)?.endpointKey || '';
        } catch {
          /* ignore */
        }
      }
      if (!targetEndpointKey) {
        setNotice({
          ok: false,
          text: vi
            ? 'Bản đồ nhà chưa có điểm đến (Endpoint). Hãy tạo ít nhất 1 Endpoint ở mục Bản đồ trước khi tạo mẫu chạy thật.'
            : 'This house map has no endpoints yet. Add at least one endpoint on the map first.'
        });
        return;
      }
      const workflow = await workflowApi.create(houseId, {
        name: vi ? `Tuần tra Đa bước v2 (${targetEndpointKey})` : `Multi-Step v2 Patrol (${targetEndpointKey})`,
        description: vi
          ? `Quy trình đa bước chuẩn MQTT v2 chạy thật trên Robot: Di chuyển tới ${targetEndpointKey} -> Chờ ổn định -> Đọc cảm biến môi trường -> Phân tích AI Camera -> Chụp ảnh Snapshot -> Phát giọng nói TTS -> Kiểm tra điều kiện -> Ghi nhận sự kiện.`
          : `Executable multi-step v2 workflow: Move to ${targetEndpointKey} -> Wait -> Read sensors -> AI Vision -> Capture snapshot -> Speak TTS -> Check condition -> Log event.`,
        workflowType: 'PATROL',
        template: false,
        variableContract: {}
      });
      workflowId = workflow.workflowId;
      const runnableTasks = [
        {
          name: vi ? '1. Điều hướng tới điểm kiểm tra' : '1. Navigate to checkpoint',
          taskType: 'SEQUENCE',
          description: vi ? `Di chuyển robot tới điểm ${targetEndpointKey} và dừng ổn định.` : `Move robot to ${targetEndpointKey} and stabilize.`,
          steps: [
            {
              name: vi ? `Đi tới ${targetEndpointKey}` : `Move to ${targetEndpointKey}`,
              stepType: 'NAVIGATE',
              action: 'MOVE_TO_POINT',
              description: '',
              timeoutSeconds: 90,
              retryCount: 0,
              retryDelaySeconds: 0,
              status: 'ENABLED' as const,
              staticConfig: { schemaVersion: 1, endpointKey: targetEndpointKey, maxSpeed: 0.15 },
              inputContract: {},
              outputMapping: {}
            },
            {
              name: vi ? 'Chờ ổn định tại điểm' : 'Stabilize at checkpoint',
              stepType: 'CONDITION',
              action: 'WAIT',
              description: '',
              timeoutSeconds: 10,
              retryCount: 0,
              retryDelaySeconds: 0,
              status: 'ENABLED' as const,
              staticConfig: { schemaVersion: 1, durationSeconds: 1 },
              inputContract: {},
              outputMapping: {}
            }
          ]
        },
        {
          name: vi ? '2. Thu thập cảm biến & AI Vision' : '2. Sense environment & AI Vision',
          taskType: 'SENSE_AND_DETECT',
          description: vi ? 'Đọc cảm biến nhiệt/khói và nhận diện người qua camera.' : 'Read sensors and analyze camera vision.',
          steps: [
            {
              name: vi ? 'Đọc cảm biến môi trường' : 'Read environment sensors',
              stepType: 'SENSE_AND_DETECT',
              action: 'READ_ENVIRONMENT',
              description: '',
              timeoutSeconds: 20,
              retryCount: 0,
              retryDelaySeconds: 0,
              status: 'ENABLED' as const,
              staticConfig: { schemaVersion: 1, sensors: ['SMOKE', 'TEMPERATURE', 'HUMIDITY', 'AIR_QUALITY'], durationSeconds: 3, sampleIntervalMs: 500 },
              inputContract: {},
              outputMapping: {}
            },
            {
              name: vi ? 'Phân tích AI phát hiện người' : 'Analyze vision for person',
              stepType: 'SENSE_AND_DETECT',
              action: 'ANALYZE_VISION',
              description: '',
              timeoutSeconds: 15,
              retryCount: 0,
              retryDelaySeconds: 0,
              status: 'ENABLED' as const,
              staticConfig: { schemaVersion: 1, mode: 'PERSON_DETECTION', minConfidence: 0.6, maxAgeSeconds: 3 },
              inputContract: {},
              outputMapping: {}
            }
          ]
        },
        {
          name: vi ? '3. Chụp bằng chứng, Phát loa & Ghi nhật ký' : '3. Capture media, TTS & Log event',
          taskType: 'INCIDENT_RESPONSE',
          description: vi ? 'Chụp ảnh thực tế từ camera robot, phát thông báo giọng nói và lưu sự kiện.' : 'Capture snapshot, play TTS audio, and record mission event.',
          steps: [
            {
              name: vi ? 'Chụp ảnh tại điểm tuần tra' : 'Capture checkpoint snapshot',
              stepType: 'EXECUTE_ACTION',
              action: 'CAPTURE_MEDIA',
              description: '',
              timeoutSeconds: 45,
              retryCount: 0,
              retryDelaySeconds: 0,
              status: 'ENABLED' as const,
              staticConfig: { schemaVersion: 1, mode: 'SNAPSHOT' },
              inputContract: {},
              outputMapping: {}
            },
            {
              name: vi ? 'Phát thông báo giọng nói TTS' : 'Announce via TTS',
              stepType: 'EXECUTE_ACTION',
              action: 'PLAY_AUDIO',
              description: '',
              timeoutSeconds: 20,
              retryCount: 0,
              retryDelaySeconds: 0,
              status: 'ENABLED' as const,
              staticConfig: { schemaVersion: 1, mode: 'TTS', content: vi ? 'Robot đã hoàn tất kiểm tra khu vực an toàn.' : 'Robot completed checkpoint inspection.' },
              inputContract: {},
              outputMapping: {}
            },
            {
              name: vi ? 'Kiểm tra kết quả phát hiện' : 'Check detection result',
              stepType: 'CONDITION',
              action: 'CHECK_IF',
              description: '',
              timeoutSeconds: 10,
              retryCount: 0,
              retryDelaySeconds: 0,
              status: 'ENABLED' as const,
              staticConfig: { schemaVersion: 1, leftOperand: 'detected', operator: 'EQ', rightOperand: true, onTrue: 'CONTINUE', onFalse: 'CONTINUE' },
              inputContract: {},
              outputMapping: {}
            },
            {
              name: vi ? 'Ghi nhận hoàn tất kiểm tra' : 'Log checkpoint completion',
              stepType: 'NOTIFY',
              action: 'LOG_EVENT',
              description: '',
              timeoutSeconds: 15,
              retryCount: 0,
              retryDelaySeconds: 0,
              status: 'ENABLED' as const,
              staticConfig: {
                schemaVersion: 1,
                eventType: 'PATROL_CHECKPOINT_DONE',
                severity: 'INFO',
                title: vi ? 'Hoàn tất kiểm tra điểm tuần tra' : 'Checkpoint inspection completed',
                description: vi ? `Đã kiểm tra cảm biến, AI, chụp ảnh và phát TTS tại ${targetEndpointKey}.` : `Completed sensor, AI, snapshot, and TTS check at ${targetEndpointKey}.`
              },
              inputContract: {},
              outputMapping: {}
            }
          ]
        }
      ];
      for (const t of runnableTasks) {
        const task = await workflowApi.addTask(houseId, workflowId, {
          name: t.name,
          taskType: t.taskType,
          description: t.description,
          required: true,
          status: 'ENABLED'
        });
        createdTaskIds.push(task.taskId);
        for (const step of t.steps) {
          await workflowApi.addStep(houseId, workflowId, task.taskId, step);
        }
      }
      setNotice({
        ok: true,
        text: vi
          ? 'Đã tạo quy trình Đa bước v2 (8 bước chuẩn) sẵn sàng kích hoạt và chạy thật!'
          : 'Created runnable 8-step Multi-Step v2 workflow!'
      });
      if (selectionVersionRef.current === selectionAtStart) {
        selectedIdRef.current = workflowId;
        await refresh(workflowId);
      } else {
        await refresh();
      }
    } catch (e) {
      if (workflowId !== null) {
        try {
          for (const taskId of createdTaskIds.reverse()) await workflowApi.deleteTask(houseId, workflowId, taskId);
          await workflowApi.remove(houseId, workflowId);
        } catch {
          /* ignore */
        }
      }
      setNotice({
        ok: false,
        text: e instanceof Error ? e.message : (vi ? 'Không thể tạo mẫu Đa bước v2.' : 'Could not create runnable v2 sample.')
      });
      await refresh();
    } finally {
      createSampleInFlightRef.current = false;
      setLoading(false);
    }
  };

  const addTask = async () => {
    if (!selected || !houseId) return;
    const raw = await prompt({
      title: vi ? 'Thêm công việc vào quy trình' : 'Add a workflow task',
      description: vi ? `Nhập tên công việc mới cho “${selected.name}”. Bạn có thể cấu hình các bước sau khi tạo.` : `Enter a name for a new task in “${selected.name}”. You can configure its steps after creating it.`,
      inputLabel: vi ? 'Tên công việc' : 'Task name',
      inputPlaceholder: vi ? 'Ví dụ: Tuần tra tầng 1' : 'Example: Patrol floor 1',
      confirmLabel: vi ? 'Thêm công việc' : 'Add task',
      cancelLabel: vi ? 'Hủy' : 'Cancel'
    });
    if (!raw?.trim()) return;
    const body: WorkflowTaskWrite = { name: raw.trim(), taskType: 'SEQUENCE', description: '', required: true, status: 'ENABLED' };
    if (await act(() => workflowApi.addTask(houseId, selected.workflowId, body), vi ? 'Đã thêm công việc mới.' : 'Task added.')) {
      await refresh();
    }
  };

  const editTask = async (task: WorkflowDefinition['tasks'][number]) => {
    if (!selected || !houseId) return;
    const name = await prompt({
      title: vi ? 'Đổi tên công việc' : 'Rename task',
      description: vi ? `Cập nhật tên cho công việc trong “${selected.name}”.` : `Update the task name in “${selected.name}”.`,
      inputLabel: vi ? 'Tên công việc' : 'Task name',
      defaultValue: task.name,
      confirmLabel: vi ? 'Lưu tên' : 'Save name',
      cancelLabel: vi ? 'Hủy' : 'Cancel'
    });
    if (!name?.trim()) return;
    const body: WorkflowTaskWrite = {
      name: name.trim(),
      taskType: task.taskType || '',
      description: task.description || '',
      required: task.required,
      status: task.status === 'ENABLED' ? 'ENABLED' : 'DISABLED'
    };
    if (await act(() => workflowApi.updateTask(houseId, selected.workflowId, task.taskId, body), vi ? 'Đã cập nhật tên công việc.' : 'Task updated.')) {
      await refresh();
    }
  };

  const addStep = (taskId: number) => {
    const draft = newStepDraft(taskId, endpoints[0]?.endpointKey || '');
    draft.name = vi ? 'Đi tới điểm đến' : 'Go to destination';
    setStepDraft(draft);
  };

  const editStep = (taskId: number, step: WorkflowDefinition['tasks'][number]['steps'][number]) => {
    const config = step.staticConfig || {};
    const validStepTypes: StepEditorDraft['stepType'][] = ['NAVIGATE', 'CONDITION', 'SENSE_AND_DETECT', 'EXECUTE_ACTION', 'NOTIFY'];
    const resolvedStepType = validStepTypes.includes(step.stepType as StepEditorDraft['stepType'])
      ? (step.stepType as StepEditorDraft['stepType'])
      : 'NAVIGATE';
    const rawSensors = Array.isArray(config.sensors) ? config.sensors.map(String) : ['SMOKE', 'TEMPERATURE'];

    setStepDraft({
      ...newStepDraft(taskId, endpoints[0]?.endpointKey || ''),
      stepId: step.stepId,
      name: step.name,
      description: step.description || '',
      stepType: resolvedStepType,
      action: (step.action || 'MOVE_TO_POINT') as StepEditorDraft['action'],
      endpointKey: String(config.endpointKey || config.endpoint_id || config.dockEndpointKey || config.dock_endpoint_id || endpoints[0]?.endpointKey || ''),
      zoneKey: String(config.zoneKey || config.zone_id || zones[0]?.zoneKey || ''),
      pathPattern: (config.pathPattern || config.path_pattern) === 'WALL_FOLLOWING' ? 'WALL_FOLLOWING' : 'ZIGZAG',
      coverageRequired: Number(config.coverageRequired ?? config.coverage_required ?? 80),
      maxSpeed: Number(config.maxSpeed ?? config.max_speed ?? 0.15),
      timeoutSeconds: step.timeoutSeconds ?? (step.action === 'ANALYZE_VISION' ? 15 : 60),
      retryCount: step.retryCount ?? 0,
      retryDelaySeconds: step.retryDelaySeconds ?? 0,
      waitDurationSeconds: Number(config.durationSeconds ?? config.duration_seconds ?? 1),
      leftOperand: String(config.leftOperand ?? config.left_operand ?? 'detected'),
      operator: (config.operator as StepEditorDraft['operator']) || 'EQ',
      rightOperand: typeof config.rightOperand === 'object' ? JSON.stringify(config.rightOperand) : String(config.rightOperand ?? config.right_operand ?? 'true'),
      onTrue: String(config.onTrue ?? config.on_true ?? 'CONTINUE'),
      onFalse: String(config.onFalse ?? config.on_false ?? 'CONTINUE'),
      sensors: rawSensors.length ? rawSensors : ['SMOKE', 'TEMPERATURE'],
      envDurationSeconds: Number(config.durationSeconds ?? config.duration_seconds ?? 5),
      sampleIntervalMs: Number(config.sampleIntervalMs ?? config.sample_interval_ms ?? 500),
      visionMode: (config.mode as StepEditorDraft['visionMode']) || 'PERSON_DETECTION',
      minConfidence: Number(config.minConfidence ?? config.min_confidence ?? 0.6),
      maxAgeSeconds: Number(config.maxAgeSeconds ?? config.max_age_seconds ?? 3),
      audioMode: config.mode === 'SIREN' ? 'SIREN' : 'TTS',
      audioContent: String(config.content ?? 'Robot đã đến điểm kiểm tra.'),
      captureMode: config.mode === 'VIDEO' ? 'VIDEO' : 'SNAPSHOT',
      captureDurationSeconds: Number(config.durationSeconds ?? config.duration_seconds ?? 5),
      eventType: String(config.eventType ?? config.event_type ?? 'PATROL_CHECKPOINT'),
      eventTitle: String(config.title ?? ''),
      eventDescription: String(config.description ?? 'Đã hoàn tất bước kiểm tra.'),
      alertType: String(config.alertType ?? config.alert_type ?? 'SECURITY_INTRUSION'),
      alertTitle: String(config.title ?? ''),
      alertMessage: String(config.message ?? 'Phát hiện dấu hiệu cần kiểm tra.'),
      severity: (config.severity as StepEditorDraft['severity']) || 'WARNING'
    });
  };

  const saveStep = async () => {
    if (!selected || !houseId || !stepDraft) return;
    const { taskId, stepId, ...draft } = stepDraft;
    if (!draft.name.trim()) {
      setNotice({ ok: false, text: vi ? 'Vui lòng nhập tên bước.' : 'Please enter a step name.' });
      return;
    }

    let staticConfig: Record<string, unknown> = { schemaVersion: 1 };
    let timeoutSeconds = Math.max(1, Number(draft.timeoutSeconds) || 60);
    let retryCount = Math.max(0, Number(draft.retryCount) || 0);
    let retryDelaySeconds = Math.max(0, Number(draft.retryDelaySeconds) || 0);

    if (draft.action === 'MOVE_TO_POINT' || draft.action === 'DOCK' || draft.action === 'PATROL_ZONE') {
      const resourceKey = draft.action === 'PATROL_ZONE' ? draft.zoneKey : draft.endpointKey;
      if (!resourceKey || draft.maxSpeed <= 0 || draft.maxSpeed > maxSpeedLimit || timeoutSeconds < 1) {
        setNotice({
          ok: false,
          text: vi
            ? `Kiểm tra điểm/vùng, tốc độ (0–${maxSpeedLimit.toFixed(2)} m/s) và thời gian chờ.`
            : `Check destination, speed (0–${maxSpeedLimit.toFixed(2)} m/s), and timeout.`
        });
        return;
      }
      if (draft.action === 'MOVE_TO_POINT') {
        timeoutSeconds = Math.min(timeoutSeconds, 120);
        staticConfig = { schemaVersion: 1, endpointKey: draft.endpointKey, maxSpeed: draft.maxSpeed };
      } else if (draft.action === 'DOCK') {
        staticConfig = { schemaVersion: 1, dockEndpointKey: draft.endpointKey, maxSpeed: draft.maxSpeed };
      } else {
        staticConfig = { schemaVersion: 1, zoneKey: draft.zoneKey, pathPattern: draft.pathPattern, coverageRequired: draft.coverageRequired, maxSpeed: draft.maxSpeed };
      }
    } else if (draft.action === 'WAIT') {
      retryCount = 0;
      retryDelaySeconds = 0;
      staticConfig = { schemaVersion: 1, durationSeconds: 1 };
    } else if (draft.action === 'CHECK_IF') {
      if (!draft.leftOperand.trim() || !draft.onTrue.trim() || !draft.onFalse.trim()) {
        setNotice({ ok: false, text: vi ? 'Vui lòng nhập đủ biến điều kiện và nhánh đúng/sai.' : 'Enter operand and true/false targets.' });
        return;
      }
      let parsedRight: unknown = draft.rightOperand.trim();
      if (parsedRight === 'true') parsedRight = true;
      else if (parsedRight === 'false') parsedRight = false;
      else if (parsedRight !== '' && !Number.isNaN(Number(parsedRight))) parsedRight = Number(parsedRight);
      else if (draft.operator === 'IN' || draft.operator === 'NOT_IN') {
        try {
          const arr = JSON.parse(String(parsedRight));
          parsedRight = Array.isArray(arr) ? arr : String(parsedRight).split(',').map(s => s.trim()).filter(Boolean);
        } catch {
          parsedRight = String(parsedRight).split(',').map(s => s.trim()).filter(Boolean);
        }
      }
      staticConfig = {
        schemaVersion: 1,
        leftOperand: draft.leftOperand.trim(),
        operator: draft.operator,
        rightOperand: parsedRight,
        onTrue: draft.onTrue.trim(),
        onFalse: draft.onFalse.trim()
      };
    } else if (draft.action === 'READ_ENVIRONMENT') {
      if (!draft.sensors.length) {
        setNotice({ ok: false, text: vi ? 'Hãy chọn ít nhất 1 cảm biến môi trường.' : 'Select at least one environment sensor.' });
        return;
      }
      const dur = Math.max(1, Math.min(60, Number(draft.envDurationSeconds) || 5));
      const interval = Math.max(100, Math.min(10000, Number(draft.sampleIntervalMs) || 500));
      staticConfig = {
        schemaVersion: 1,
        sensors: draft.sensors,
        durationSeconds: dur,
        sampleIntervalMs: interval
      };
    } else if (draft.action === 'ANALYZE_VISION') {
      timeoutSeconds = Math.max(1, Math.min(30, timeoutSeconds));
      const maxAge = Math.max(1, Math.min(10, Number(draft.maxAgeSeconds) || 3));
      const conf = Math.max(0, Math.min(1, Number(draft.minConfidence) || 0.6));
      staticConfig = {
        schemaVersion: 1,
        mode: draft.visionMode,
        ...(draft.visionMode !== 'MOTION' ? { minConfidence: conf } : {}),
        maxAgeSeconds: maxAge
      };
    } else if (draft.action === 'PLAY_AUDIO') {
      if (draft.audioMode === 'TTS') {
        const text = draft.audioContent.trim();
        if (!text || text.length > 200) {
          setNotice({ ok: false, text: vi ? 'Nội dung phát giọng nói TTS phải từ 1–200 ký tự.' : 'TTS content must be 1–200 characters.' });
          return;
        }
        staticConfig = { schemaVersion: 1, mode: 'TTS', content: text };
      } else {
        staticConfig = { schemaVersion: 1, mode: 'SIREN' };
      }
    } else if (draft.action === 'CAPTURE_MEDIA') {
      if (draft.captureMode === 'VIDEO') {
        const dur = Math.max(1, Math.min(15, Number(draft.captureDurationSeconds) || 5));
        staticConfig = { schemaVersion: 1, mode: 'VIDEO', durationSeconds: dur };
      } else {
        staticConfig = { schemaVersion: 1, mode: 'SNAPSHOT' };
      }
    } else if (draft.action === 'LOG_EVENT') {
      const evType = draft.eventType.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
      const desc = draft.eventDescription.trim();
      if (!evType || !desc) {
        setNotice({ ok: false, text: vi ? 'Vui lòng nhập mã sự kiện và nội dung mô tả.' : 'Enter event type and description.' });
        return;
      }
      staticConfig = {
        schemaVersion: 1,
        eventType: evType,
        severity: draft.severity,
        ...(draft.eventTitle.trim() ? { title: draft.eventTitle.trim() } : {}),
        description: desc
      };
    } else if (draft.action === 'PUSH_ALERT') {
      const alType = draft.alertType.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
      const msg = draft.alertMessage.trim();
      if (!alType || !msg) {
        setNotice({ ok: false, text: vi ? 'Vui lòng nhập mã cảnh báo và nội dung thông báo.' : 'Enter alert type and message.' });
        return;
      }
      staticConfig = {
        schemaVersion: 1,
        alertType: alType,
        severity: draft.severity,
        ...(draft.alertTitle.trim() ? { title: draft.alertTitle.trim() } : {}),
        message: msg,
        recipientScope: 'HOUSE_MEMBERS'
      };
    }

    const body: WorkflowStepWrite = {
      name: draft.name.trim(),
      stepType: draft.stepType,
      action: draft.action,
      description: draft.description.trim(),
      timeoutSeconds,
      retryCount,
      retryDelaySeconds,
      status: 'ENABLED',
      staticConfig,
      inputContract: {},
      outputMapping: {}
    };
    setSavingStep(true);
    const ok = await act(
      () => stepId
        ? workflowApi.updateStep(houseId, selected.workflowId, taskId, stepId, body)
        : workflowApi.addStep(houseId, selected.workflowId, taskId, body),
      vi ? (stepId ? 'Đã cập nhật bước thực hiện.' : 'Đã thêm bước mới.') : (stepId ? 'Step updated.' : 'Step added.')
    );
    if (ok) {
      setStepDraft(null);
      await refresh();
    }
    setSavingStep(false);
  };

  const remove = async (kind: 'task' | 'step', taskId: number, stepId?: number) => {
    if (!selected || !houseId) return;
    const task = selected.tasks?.find(item => item.taskId === taskId);
    const step = task?.steps?.find(item => item.stepId === stepId);
    const label = kind === 'task' ? task?.name : step?.name;
    const accepted = await confirm({
      title: kind === 'task' ? (vi ? 'Xóa công việc khỏi quy trình?' : 'Delete this task?') : (vi ? 'Xóa bước khỏi công việc?' : 'Delete this step?'),
      description: vi
        ? `“${label || (kind === 'task' ? 'Công việc' : 'Bước')}” sẽ bị xóa khỏi “${selected.name}”. Thao tác này không thể hoàn tác.`
        : `“${label || (kind === 'task' ? 'Task' : 'Step')}” will be removed from “${selected.name}”. This cannot be undone.`,
      confirmLabel: vi ? 'Xóa mục' : 'Delete item',
      cancelLabel: vi ? 'Giữ lại' : 'Keep item',
      tone: 'danger'
    });
    if (!accepted) return;
    const fn = kind === 'task'
      ? () => workflowApi.deleteTask(houseId, selected.workflowId, taskId)
      : () => workflowApi.deleteStep(houseId, selected.workflowId, taskId, stepId!);
    if (await act(fn, vi ? (kind === 'task' ? 'Đã xóa công việc.' : 'Đã xóa bước.') : 'Deleted.')) {
      await refresh();
    }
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
      : {
          ...previous,
          tasks: (previous.tasks || []).map(task =>
            task.taskId === taskId
              ? { ...task, steps: reorderSequence<WorkflowStep>(task.steps || [], next, step => step.stepId) }
              : task
          )
        };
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
        if (selectionVersionRef.current === selectionVersion && selectedIdRef.current === workflowId) {
          setValidation(result);
        }
      }, vi ? 'Đã kiểm tra tính hợp lệ của quy trình.' : 'Workflow validated.');
      return;
    }
    if (action === 'version') {
      if (!await confirm({
        title: vi ? 'Tạo phiên bản nháp mới?' : 'Create a new draft version?',
        description: vi ? `Hệ thống sẽ tạo một phiên bản nháp mới dựa trên “${selected.name}”. Phiên bản hiện tại vẫn được giữ nguyên.` : `The backend will create a new draft based on “${selected.name}”. The current version will remain unchanged.`,
        confirmLabel: vi ? 'Tạo phiên bản' : 'Create version',
        cancelLabel: vi ? 'Tiếp tục chỉnh bản này' : 'Keep editing this version',
        tone: 'info'
      })) return;
      if (await act(() => workflowApi.version(houseId, workflowId), vi ? 'Đã tạo phiên bản nháp mới.' : 'New draft version created.')) {
        await refresh();
      }
      return;
    }
    const actionCopy = action === 'activate'
      ? {
          title: vi ? 'Kích hoạt quy trình này?' : 'Activate this workflow?',
          description: vi ? `“${selected.name}” sẽ trở thành quy trình đang hoạt động và có thể được dùng để tạo liên kết nhiệm vụ.` : `“${selected.name}” will become active and can be used to create mission bindings.`,
          confirmLabel: vi ? 'Kích hoạt' : 'Activate',
          tone: 'primary' as const
        }
      : action === 'deactivate'
        ? {
            title: vi ? 'Ngừng hoạt động quy trình?' : 'Deactivate this workflow?',
            description: vi ? `“${selected.name}” sẽ không còn được chọn cho liên kết mới cho đến khi được kích hoạt lại.` : `“${selected.name}” will no longer be available for new bindings until reactivated.`,
            confirmLabel: vi ? 'Ngừng hoạt động' : 'Deactivate',
            tone: 'danger' as const
          }
        : {
            title: vi ? 'Lưu trữ quy trình?' : 'Archive this workflow?',
            description: vi ? `“${selected.name}” sẽ được đưa vào kho lưu trữ và không còn dùng để tạo liên kết mới.` : `“${selected.name}” will be archived and unavailable for new bindings.`,
            confirmLabel: vi ? 'Lưu trữ' : 'Archive',
            tone: 'danger' as const
          };
    if (!await confirm({ ...actionCopy, cancelLabel: vi ? 'Hủy' : 'Cancel' })) return;
    if (await act(() => workflowApi.lifecycle(houseId, workflowId, action), vi ? 'Đã cập nhật trạng thái quy trình.' : 'Workflow status updated.')) {
      await refresh();
    }
  };

  if (!houseId) return <EmptyNotice lang={lang} />;

  return (
    <div className="mx-auto max-w-7xl p-5 sm:p-7">
      <ToastViewport toasts={toasts} onDismiss={dismiss} vi={vi} />

      <PageHeading
        lang={lang}
        title={vi ? 'Quy trình robot' : 'Robot workflows'}
        subtitle={vi ? 'Thiết kế kịch bản tuần tra, cấu hình từng bước hành động và chọn điểm đến trực tiếp từ bản đồ.' : 'Build robot workflows from backend capabilities and choose destinations directly from the map.'}
        onRefresh={() => { void refresh(); void loadStepCatalog(); }}
        loading={loading || stepCatalogLoading}
        badge={
          capabilities ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/80 bg-sky-50/80 px-2.5 py-1 text-[11px] font-medium text-sky-800">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
              {executableNavigation.length
                ? (vi ? `Hỗ trợ thực thi: ${executableNavigation.join(', ')}` : `Executable: ${executableNavigation.join(', ')}`)
                : (vi ? 'Chế độ thiết kế bản nháp' : 'Draft design mode')}
            </span>
          ) : null
        }
        action={
          isOwner ? (
            <>
              <button className={secondary} disabled={loading} onClick={() => void createRunnableSample()}>
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                {vi ? 'Tạo mẫu Đa bước v2 (Chạy thật)' : 'Create Runnable v2 Sample'}
              </button>
              <button className={secondary} disabled={loading} onClick={() => void createSample()}>
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                {vi ? 'Tạo mẫu Flow 1 (BE)' : 'Create BE Flow 1 sample'}
              </button>
              <button className={primary} onClick={startNewWorkflow}>
                <Plus className="h-4 w-4" />
                {vi ? 'Tạo quy trình mới' : 'New workflow'}
              </button>
            </>
          ) : null
        }
      />

      {resourceNotice && (
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>{resourceNotice}</span>
        </div>
      )}

      {stepCatalogError && (
        <div role="status" className="mb-4 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            {vi ? 'Không thể tải danh mục Step Type từ BE; hãy thử làm mới trước khi thêm bước.' : 'Could not load the backend Step Type catalog. Refresh before adding a step.'}{' '}
            {stepCatalogError}
          </span>
        </div>
      )}

      {/* Modal tạo / sửa thông tin quy trình */}
      {editingWorkflowTarget && (
        <WorkflowMetadataDialog
          mode={editingWorkflowTarget}
          form={form}
          saving={savingWorkflow}
          vi={vi}
          onChange={setForm}
          onClose={() => !savingWorkflow && setEditingWorkflowTarget(null)}
          onSave={() => void saveWorkflow()}
        />
      )}

      {/* Modal thêm / sửa bước */}
      {stepDraft && (
        <StepEditorDialog
          draft={stepDraft}
          endpoints={endpoints}
          zones={zones}
          stepTypes={stepTypes}
          actions={navigationActions}
          pathPatterns={navigateCapability?.pathPatterns || ['ZIGZAG', 'WALL_FOLLOWING']}
          maxSpeedLimit={maxSpeedLimit}
          vi={vi}
          saving={savingStep}
          onChange={setStepDraft}
          onClose={() => setStepDraft(null)}
          onSave={() => void saveStep()}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)] items-start">
        {/* CỘT TRÁI: DANH SÁCH QUY TRÌNH */}
        <aside className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
          <div className="mb-3 flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {vi ? 'Danh sách quy trình' : 'Workflows'}
              </h3>
            </div>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
              {filteredItems.length}/{items.length}
            </span>
          </div>

          {/* Thanh tìm kiếm nhanh */}
          <div className="relative mb-2.5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={vi ? 'Tìm tên quy trình, ID...' : 'Search workflows...'}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-7 text-xs text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/10"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Bộ lọc trạng thái */}
          <div className="mb-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-100/80 p-1">
            {([
              { key: 'ALL', vi: 'Tất cả', en: 'All' },
              { key: 'DRAFT', vi: 'Nháp', en: 'Draft' },
              { key: 'ACTIVE', vi: 'Đang bật', en: 'Active' },
              { key: 'ARCHIVED', vi: 'Lưu trữ', en: 'Archived' }
            ] as const).map(tab => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`rounded-lg py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-white text-sky-700 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {vi ? tab.vi : tab.en}
                </button>
              );
            })}
          </div>

          {/* Danh sách */}
          {loading && !items.length ? (
            <Loading lang={lang} />
          ) : filteredItems.length ? (
            <div className="max-h-[calc(100vh-290px)] space-y-1.5 overflow-y-auto pr-0.5">
              {filteredItems.map(w => {
                const isSelected = selected?.workflowId === w.workflowId;
                const wfType = workflowTypeLabels[w.workflowType] || {
                  vi: w.workflowType || 'Tùy chỉnh',
                  en: w.workflowType || 'Custom',
                  color: 'bg-slate-100 text-slate-600 ring-slate-200'
                };
                return (
                  <button
                    key={w.workflowId}
                    type="button"
                    onClick={() => void selectWorkflow(w)}
                    className={`group relative w-full rounded-xl border p-3 text-left transition-all ${
                      isSelected
                        ? 'border-sky-300 bg-sky-50/60 shadow-2xs ring-1 ring-sky-200/80'
                        : 'border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className={`line-clamp-2 text-xs font-bold leading-snug ${isSelected ? 'text-sky-950' : 'text-slate-800'}`}>
                        {w.name}
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
                      <StatusBadge status={w.status} vi={vi} />
                      <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-400">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${wfType.color}`}>
                          {vi ? wfType.vi : wfType.en}
                        </span>
                        <span>v{w.versionNo}</span>
                        <span>·</span>
                        <span>#{w.workflowId}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 px-3 py-10 text-center">
              <p className="text-xs font-medium text-slate-400">
                {items.length
                  ? (vi ? 'Không tìm thấy quy trình phù hợp bộ lọc.' : 'No workflows match your filter.')
                  : (vi ? 'Chưa có quy trình nào.' : 'No workflows yet.')}
              </p>
            </div>
          )}
        </aside>

        {/* CỘT PHẢI: CHI TIẾT QUY TRÌNH */}
        <section className="min-w-0 space-y-5">
          {selected ? (
            <>
              {/* KHỐI HEADER THÔNG TIN QUY TRÌNH */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={selected.status} vi={vi} />
                      {(() => {
                        const wfType = workflowTypeLabels[selected.workflowType];
                        return (
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${wfType?.color || 'bg-slate-100 text-slate-600 ring-slate-200'}`}>
                            {wfType ? (vi ? wfType.vi : wfType.en) : selected.workflowType}
                          </span>
                        );
                      })()}
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        {vi ? `Phiên bản v${selected.versionNo}` : `Version v${selected.versionNo}`}
                      </span>
                      <span className="text-xs font-medium text-slate-400">ID #{selected.workflowId}</span>
                    </div>

                    <h2 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900">
                      {selected.name}
                    </h2>

                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {selected.description || (vi ? 'Chưa có mô tả cho quy trình này.' : 'No description provided.')}
                    </p>
                  </div>

                  {/* Thống kê nhanh */}
                  <div className="flex shrink-0 items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5">
                    <div className="text-center">
                      <p className="text-base font-bold text-slate-800">{selected.tasks?.length || 0}</p>
                      <p className="text-[10px] font-medium text-slate-500">{vi ? 'Công việc' : 'Tasks'}</p>
                    </div>
                    <div className="h-6 w-px bg-slate-200" />
                    <div className="text-center">
                      <p className="text-base font-bold text-slate-800">{totalStepsCount}</p>
                      <p className="text-[10px] font-medium text-slate-500">{vi ? 'Bước xử lý' : 'Steps'}</p>
                    </div>
                  </div>
                </div>

                {/* THANH CÔNG CỤ THAO TÁC (ACTION TOOLBAR) */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {editable && (
                      <button type="button" className={secondary} onClick={openEditWorkflowModal}>
                        <Pencil className="h-3.5 w-3.5 text-slate-500" />
                        {vi ? 'Sửa thông tin' : 'Edit details'}
                      </button>
                    )}
                    <button type="button" className={secondary} onClick={() => void lifecycle('validate')}>
                      <ShieldCheck className="h-3.5 w-3.5 text-sky-600" />
                      {vi ? 'Kiểm tra hợp lệ' : 'Validate'}
                    </button>
                    <button type="button" className={secondary} onClick={() => void lifecycle('version')}>
                      <Copy className="h-3.5 w-3.5 text-slate-500" />
                      {vi ? 'Tạo bản nháp mới' : 'New draft version'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selected.status === 'DRAFT' && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700"
                        onClick={() => void lifecycle('activate')}
                      >
                        <Play className="h-3.5 w-3.5" />
                        {vi ? 'Kích hoạt quy trình' : 'Activate'}
                      </button>
                    )}
                    {selected.status === 'ACTIVE' && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                        onClick={() => void lifecycle('deactivate')}
                      >
                        <PauseCircle className="h-3.5 w-3.5" />
                        {vi ? 'Ngừng hoạt động' : 'Deactivate'}
                      </button>
                    )}
                    {selected.status !== 'ARCHIVED' && (
                      <button type="button" className={secondary} onClick={() => void lifecycle('archive')}>
                        <Archive className="h-3.5 w-3.5 text-slate-500" />
                        {vi ? 'Lưu trữ' : 'Archive'}
                      </button>
                    )}
                    {selected.status === 'DRAFT' && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/60 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100/80"
                        onClick={async () => {
                          const accepted = await confirm({
                            title: vi ? 'Xóa quy trình nháp?' : 'Delete draft workflow?',
                            description: vi
                              ? `Bản nháp “${selected.name}” và toàn bộ công việc/bước bên trong sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`
                              : `Draft “${selected.name}” and all its tasks and steps will be deleted. This cannot be undone.`,
                            confirmLabel: vi ? 'Xóa bản nháp' : 'Delete draft',
                            cancelLabel: vi ? 'Giữ lại' : 'Keep draft',
                            tone: 'danger'
                          });
                          if (accepted) {
                            void act(() => workflowApi.remove(houseId, selected.workflowId), vi ? 'Đã xóa quy trình nháp.' : 'Workflow deleted.').then(ok => ok && refresh());
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {vi ? 'Xóa nháp' : 'Delete draft'}
                      </button>
                    )}
                  </div>
                </div>

                {/* KẾT QUẢ KIỂM TRA HỢP LỆ (NẾU CÓ) */}
                {validation && (
                  <div
                    className={`mt-4 flex items-start justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                      validation.valid
                        ? 'border-emerald-200 bg-emerald-50/90 text-emerald-900'
                        : 'border-amber-200 bg-amber-50/90 text-amber-900'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {validation.valid ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      )}
                      <div>
                        <p className="font-bold">
                          {validation.valid
                            ? (vi ? 'Quy trình hợp lệ và sẵn sàng kích hoạt' : 'Workflow is valid and ready')
                            : (vi ? 'Phát hiện mục cần chỉnh sửa trước khi kích hoạt' : 'Validation issues found')}
                        </p>
                        {validation.issues && validation.issues.length > 0 && (
                          <ul className="mt-1.5 list-inside list-disc space-y-1 text-[11px]">
                            {validation.issues.map((x, i) => (
                              <li key={i}>
                                <span className="font-semibold">{x.path}:</span> {x.message} <span className="opacity-75">({x.code})</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setValidation(null)}
                      className="rounded-lg p-1 opacity-60 hover:bg-black/5 hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* KHỐI DANH SÁCH CÔNG VIỆC & BƯỚC THỰC HIỆN */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        {vi ? 'Lộ trình Công việc & Bước thực hiện' : 'Workflow Tasks & Execution Steps'}
                      </h3>
                      {pendingReorder && (
                        <span
                          role="status"
                          aria-live="polite"
                          className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700"
                        >
                          <LoaderCircle className="h-3 w-3 animate-spin" />
                          {vi ? 'Đang lưu thứ tự…' : 'Saving order…'}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {editable
                        ? (vi ? 'Sắp xếp các nhóm công việc (Task) và cấu hình chi tiết từng bước (Step) cho robot.' : 'Organize tasks and configure step parameters for the robot.')
                        : (vi ? 'Quy trình này đang ở chế độ chỉ xem. Tạo bản nháp mới nếu bạn muốn chỉnh sửa.' : 'Read-only mode. Create a new draft version to edit tasks or steps.')}
                    </p>
                  </div>

                  {editable && (
                    <button
                      type="button"
                      className={primary}
                      disabled={pendingReorder !== null}
                      onClick={() => void addTask()}
                    >
                      <Plus className="h-4 w-4" />
                      {vi ? 'Thêm công việc (Task)' : 'Add task'}
                    </button>
                  )}
                </div>

                <div className="mt-4 space-y-4">
                  {selected.tasks?.length ? (
                    selected.tasks.map((task, ti) => {
                      const tType = taskTypeLabels[task.taskType || ''] || {
                        vi: task.taskType || 'Công việc',
                        en: task.taskType || 'Task'
                      };
                      const stepsCount = task.steps?.length || 0;

                      return (
                        <article
                          key={task.taskId}
                          className="overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/40 transition hover:border-slate-300/80"
                        >
                          {/* TASK HEADER */}
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 bg-slate-100/70 px-4 py-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-slate-800 text-xs font-bold text-white shadow-2xs">
                                {ti + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="truncate text-sm font-bold text-slate-900">{task.name}</h4>
                                  <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                                    {vi ? tType.vi : tType.en}
                                  </span>
                                  <span className="text-[11px] font-medium text-slate-400">
                                    · {stepsCount} {vi ? 'bước' : 'steps'}
                                  </span>
                                </div>
                                {task.description && (
                                  <p className="mt-0.5 truncate text-xs text-slate-500">{task.description}</p>
                                )}
                              </div>
                            </div>

                            {editable && (
                              <div className="flex items-center gap-1.5">
                                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-2xs">
                                  <button
                                    type="button"
                                    title={vi ? 'Di chuyển công việc lên' : 'Move task up'}
                                    disabled={ti === 0}
                                    onClick={() => void move('task', null, selected.tasks.map(t => t.taskId), ti, -1)}
                                    className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title={vi ? 'Di chuyển công việc xuống' : 'Move task down'}
                                    disabled={ti === selected.tasks.length - 1}
                                    onClick={() => void move('task', null, selected.tasks.map(t => t.taskId), ti, 1)}
                                    className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                  <div className="mx-0.5 h-4 w-px bg-slate-200" />
                                  <button
                                    type="button"
                                    title={vi ? 'Đổi tên công việc' : 'Rename task'}
                                    onClick={() => void editTask(task)}
                                    className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                                  >
                                    {vi ? 'Đổi tên' : 'Rename'}
                                  </button>
                                  <button
                                    type="button"
                                    title={vi ? 'Xóa công việc' : 'Delete task'}
                                    aria-label="Delete task"
                                    onClick={() => void remove('task', task.taskId)}
                                    className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => addStep(task.taskId)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-sky-700"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  {vi ? 'Thêm bước' : 'Add step'}
                                </button>
                              </div>
                            )}
                          </div>

                          {/* STEPS LIST */}
                          <div className="divide-y divide-slate-100 bg-white">
                            {task.steps?.length ? (
                              task.steps.map((step, si) => {
                                const visual = getStepVisualMeta(step.stepType, step.action);
                                const StepIcon = visual.icon;
                                const friendlyAction = actionNames[step.action] || step.action;
                                const chips = getStepChips(step, endpoints, zones, vi);

                                return (
                                  <div
                                    key={step.stepId}
                                    className="group flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 transition hover:bg-slate-50/70"
                                  >
                                    <div className="flex min-w-0 flex-1 items-start gap-3">
                                      <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl ring-1 ring-inset ${visual.bg}`}>
                                        <StepIcon className="h-4 w-4" />
                                      </span>

                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span className="text-xs font-bold text-slate-900">
                                            {si + 1}. {step.name}
                                          </span>
                                          <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${visual.badge}`}>
                                            {friendlyAction}
                                          </span>
                                          <span className="font-mono text-[10px] text-slate-400">
                                            {step.stepType} / {step.action}
                                          </span>
                                          {step.timeoutSeconds ? (
                                            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                              <Clock className="h-2.5 w-2.5 text-slate-400" />
                                              {step.timeoutSeconds}s
                                            </span>
                                          ) : null}
                                        </div>

                                        {chips.length > 0 && (
                                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                            {chips.map((chip, ci) => (
                                              <span
                                                key={ci}
                                                className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-medium ${
                                                  chip.highlight
                                                    ? 'bg-slate-100 text-slate-800 ring-1 ring-inset ring-slate-200/80'
                                                    : 'bg-slate-50 text-slate-600 ring-1 ring-inset ring-slate-200/60'
                                                }`}
                                              >
                                                {chip.label}
                                              </span>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    {editable && (
                                      <div className="flex shrink-0 items-center gap-1 self-center">
                                        <button
                                          type="button"
                                          title={vi ? 'Chuyển bước lên' : 'Move step up'}
                                          disabled={si === 0}
                                          onClick={() => void move('step', task.taskId, task.steps.map(s => s.stepId), si, -1)}
                                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 disabled:opacity-30"
                                        >
                                          <ArrowUp className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          title={vi ? 'Chuyển bước xuống' : 'Move step down'}
                                          disabled={si === task.steps.length - 1}
                                          onClick={() => void move('step', task.taskId, task.steps.map(s => s.stepId), si, 1)}
                                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 disabled:opacity-30"
                                        >
                                          <ArrowDown className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => editStep(task.taskId, step)}
                                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                                        >
                                          {vi ? 'Sửa' : 'Edit'}
                                        </button>
                                        <button
                                          type="button"
                                          title={vi ? 'Xóa bước' : 'Delete step'}
                                          aria-label="Delete step"
                                          onClick={() => void remove('step', task.taskId, step.stepId)}
                                          className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })
                            ) : (
                              <div className="flex flex-col items-center justify-center px-4 py-6 text-center">
                                <p className="text-xs text-slate-400">
                                  {vi ? 'Công việc này chưa có bước thực hiện nào.' : 'This task has no steps yet.'}
                                </p>
                                {editable && (
                                  <button
                                    type="button"
                                    onClick={() => addStep(task.taskId)}
                                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-700"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    {vi ? 'Thêm bước đầu tiên' : 'Add first step'}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-12 text-center">
                      <Layers className="mx-auto h-8 w-8 text-slate-300" />
                      <p className="mt-2 text-sm font-semibold text-slate-700">
                        {vi ? 'Quy trình chưa có công việc (Task)' : 'No tasks in this workflow'}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {vi ? 'Hãy thêm công việc đầu tiên để bắt đầu thiết kế các bước di chuyển cho robot.' : 'Add a task to start building steps for the robot.'}
                      </p>
                      {editable && (
                        <button type="button" className={`${primary} mt-4`} onClick={() => void addTask()}>
                          <Plus className="h-4 w-4" />
                          {vi ? 'Thêm công việc đầu tiên' : 'Add first task'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* KHẢ NĂNG THỰC THI TỪ BACKEND */}
                {capabilities && (
                  <details className="mt-6 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-slate-600">
                      <span className="flex items-center gap-2">
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                        {vi ? 'Thông tin kỹ thuật & Khả năng thực thi từ Backend' : 'Backend Execution Capabilities'}
                      </span>
                      <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500 ring-1 ring-slate-200">
                        {actionCatalog.filter(i => i.executable).length}/{actionCatalog.length} {vi ? 'có handler' : 'handlers'}
                      </span>
                    </summary>
                    <div className="mt-3 border-t border-slate-200/70 pt-3">
                      <p className="mb-3 text-xs text-slate-600">
                        {executableNavigation.length
                          ? (vi
                              ? `BE đang khai báo ${executableNavigation.join(', ')} có handler. Lưu ý: Capability này chưa xác nhận Gateway đang kết nối hoặc robot đã sẵn sàng.`
                              : `The backend reports handlers for ${executableNavigation.join(', ')}. This does not confirm an active Gateway connection or a ready robot.`)
                          : (vi
                              ? 'BE chưa khai báo action điều hướng có handler thực thi.'
                              : 'The backend reports no executable navigation handler.')}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {actionCatalog.map(item => (
                          <div
                            key={`${item.type}-${item.action}`}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/60 bg-white px-3 py-2 text-[11px]"
                          >
                            <span className="min-w-0">
                              <span className="font-semibold text-slate-700">{actionNames[item.action || ''] || item.action}</span>
                              <span className="ml-1.5 font-mono text-[10px] text-slate-400">{item.type} / {item.action}</span>
                            </span>
                            <span
                              className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                item.executable ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {item.executable ? (vi ? 'Sẵn sàng' : 'Available') : (vi ? 'Chưa hỗ trợ' : 'No handler')}
                            </span>
                          </div>
                        ))}
                      </div>
                      {navigateCapability && (
                        <p className="mt-3 text-[11px] text-slate-500">
                          {vi
                            ? `Giới hạn tốc độ: ${maxSpeedLimit.toFixed(2)} m/s · Kiểu đường tuần tra: ${(navigateCapability.pathPatterns || []).join(', ')}.`
                            : `Speed limit: ${maxSpeedLimit.toFixed(2)} m/s · Patrol patterns: ${(navigateCapability.pathPatterns || []).join(', ')}.`}
                        </p>
                      )}
                    </div>
                  </details>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-20 text-center">
              <Compass className="h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                {vi ? 'Chọn một quy trình để xem hoặc chỉnh sửa' : 'Select a workflow to view or edit'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                {vi ? 'Chọn quy trình từ danh sách bên trái, hoặc bấm "Tạo quy trình mới" để bắt đầu.' : 'Choose a workflow from the left sidebar, or create a new one to get started.'}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

// ============================================================================
// 2. WORKFLOW BINDINGS PANEL (THƯ VIỆN & LIÊN KẾT)
// ============================================================================
export const WorkflowBindingsPanel: React.FC<Props> = ({ lang, houseId, isOwner }) => {
  const vi = viOf(lang);
  const { toasts, dismiss, setNotice, act } = useNotice();
  const [bindings, setBindings] = useState<WorkflowBinding[]>([]);
  const [library, setLibrary] = useState<WorkflowLibraryVersion[]>([]);
  const [workflowsMap, setWorkflowsMap] = useState<Record<number, WorkflowDefinition>>({});
  const [drafts, setDrafts] = useState<Record<number, { parameters: Record<string, unknown>; member: boolean }>>({});
  const [expandedBindingId, setExpandedBindingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [versionId, setVersionId] = useState('');
  const [parameters, setParameters] = useState<Record<string, unknown>>({});
  const [member, setMember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [endpoints, setEndpoints] = useState<EndpointView[]>([]);
  const [zones, setZones] = useState<ZoneView[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ENABLED' | 'DISABLED'>('ALL');

  useEffect(() => {
    if (!houseId) {
      setEndpoints([]);
      setZones([]);
      return;
    }
    let current = true;
    mappingApi.getMap(houseId).then(async map => {
      const [ep, z] = await Promise.all([mappingApi.listEndpoints(map.mapId), mappingApi.listZones(map.mapId)]);
      if (current) {
        setEndpoints(ep);
        setZones(z);
      }
    }).catch(() => {
      if (current) {
        setEndpoints([]);
        setZones([]);
      }
    });
    return () => { current = false; };
  }, [houseId]);

  const refreshVersionRef = useRef(0);
  const refresh = useCallback(async () => {
    if (!houseId) return;
    const requestVersion = ++refreshVersionRef.current;
    setLoading(true);
    try {
      const [bindingPage, wfPage, libPage] = await Promise.all([
        workflowApi.bindings(houseId),
        workflowApi.list(houseId, 0, 100).catch(() => null),
        isOwner ? workflowApi.library(houseId, 0, 100).catch(() => null) : Promise.resolve(null)
      ]);
      const rows = pageItems(bindingPage);
      const wfRows = pageItems<WorkflowDefinition>(wfPage);
      const libraryRows = pageItems(libPage);
      if (refreshVersionRef.current !== requestVersion) return;
      setBindings(rows);
      setWorkflowsMap(Object.fromEntries(wfRows.map(w => [w.workflowId, w])));
      setDrafts(Object.fromEntries(rows.map(row => [row.bindingId, { parameters: row.parameters || {}, member: row.memberExecutionEnabled }])));
      setLibrary(libraryRows);
    } catch (e) {
      if (refreshVersionRef.current === requestVersion) {
        setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load bindings.' });
      }
    } finally {
      if (refreshVersionRef.current === requestVersion) setLoading(false);
    }
  }, [houseId, isOwner, setNotice]);

  useEffect(() => {
    void refresh();
    return () => { refreshVersionRef.current += 1; };
  }, [refresh]);

  const getBindingDisplayName = useCallback((b: WorkflowBinding) => {
    if (b.workflowName) return String(b.workflowName);
    const wf = workflowsMap[b.workflowId];
    if (wf?.name) return wf.name;
    const libVer = library.find(item => item.versionId === b.versionId || item.definitionId === b.workflowId);
    if (libVer?.definitionDocument?.workflow?.name) {
      return String(libVer.definitionDocument.workflow.name);
    }
    return vi ? `Quy trình #${b.workflowId}` : `Workflow #${b.workflowId}`;
  }, [workflowsMap, library, vi]);

  const filteredBindings = useMemo(() => {
    return bindings.filter(b => {
      if (statusFilter === 'ENABLED' && !b.enabled) return false;
      if (statusFilter === 'DISABLED' && b.enabled) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const name = getBindingDisplayName(b).toLowerCase();
        return (
          name.includes(q) ||
          String(b.workflowId).includes(q) ||
          String(b.bindingId).includes(q) ||
          String(b.versionId).includes(q)
        );
      }
      return true;
    });
  }, [bindings, statusFilter, searchQuery, getBindingDisplayName]);

  const selectedLibraryVersion = useMemo(
    () => library.find(item => String(item.versionId) === versionId),
    [library, versionId]
  );

  const create = async () => {
    if (!houseId || !versionId) return;
    const defs = parameterDefinitions(selectedLibraryVersion);
    if (
      Object.entries(defs).some(
        ([key, type]) =>
          parameters[key] === undefined ||
          parameters[key] === '' ||
          ((type === 'ENDPOINT_KEY' || type === 'ZONE_KEY') && typeof parameters[key] !== 'string')
      )
    ) {
      setNotice({ ok: false, text: vi ? 'Hãy nhập đủ các tham số bắt buộc.' : 'Complete all required parameters.' });
      return;
    }
    setBusy(true);
    if (
      await act(
        () => workflowApi.createBinding(houseId, { versionId: Number(versionId), parameters, enabled: true, memberExecutionEnabled: member, revision: 0 }),
        vi ? 'Đã liên kết quy trình với nhà.' : 'Workflow linked to this home.'
      )
    ) {
      setVersionId('');
      setParameters({});
      await refresh();
    }
    setBusy(false);
  };

  const update = async (b: WorkflowBinding) => {
    if (!houseId) return;
    const body = { versionId: b.versionId, parameters: b.parameters || {}, enabled: !b.enabled, memberExecutionEnabled: b.memberExecutionEnabled, revision: b.revision };
    if (await act(() => workflowApi.updateBinding(houseId, b.bindingId, body), vi ? 'Đã cập nhật quyền chạy.' : 'Execution settings updated.')) {
      await refresh();
    }
  };

  const saveBinding = async (b: WorkflowBinding) => {
    if (!houseId) return;
    const params = drafts[b.bindingId]?.parameters || b.parameters || {};
    if (
      await act(
        () => workflowApi.updateBinding(houseId, b.bindingId, {
          versionId: b.versionId,
          parameters: params,
          enabled: b.enabled,
          memberExecutionEnabled: drafts[b.bindingId]?.member ?? b.memberExecutionEnabled,
          revision: b.revision
        }),
        vi ? 'Đã lưu cấu hình liên kết.' : 'Binding settings saved.'
      )
    ) {
      await refresh();
    }
  };

  if (!houseId) return <EmptyNotice lang={lang} />;

  const enabledCount = bindings.filter(b => b.enabled).length;
  const memberAllowedCount = bindings.filter(b => b.memberExecutionEnabled).length;

  return (
    <div className="mx-auto max-w-6xl p-5 sm:p-7">
      <ToastViewport toasts={toasts} onDismiss={dismiss} vi={vi} />
      <PageHeading
        lang={lang}
        title={vi ? 'Thư viện & liên kết' : 'Library & bindings'}
        subtitle={vi ? 'Chọn phiên bản quy trình đã phát hành và cấu hình quyền chạy cho ngôi nhà.' : 'Choose a published workflow version and configure who can run it for this home.'}
        onRefresh={() => void refresh()}
        loading={loading}
      />

      {/* KPI SUMMARY CARDS */}
      <div className="mb-6 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-500">{vi ? 'Tổng liên kết nhà' : 'Total bindings'}</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{bindings.length}</p>
          <p className="mt-0.5 text-[10px] text-slate-400">{vi ? 'Quy trình đã gắn với nhà' : 'Linked to this home'}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 shadow-2xs">
          <p className="text-[11px] font-semibold text-emerald-700">{vi ? 'Đang kích hoạt' : 'Enabled'}</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-800">{enabledCount}</p>
          <p className="mt-0.5 text-[10px] text-emerald-600/80">{vi ? 'Sẵn sàng khởi tạo nhiệm vụ' : 'Ready for missions'}</p>
        </div>
        <div className="rounded-2xl border border-sky-200/80 bg-sky-50/40 p-4 shadow-2xs">
          <p className="text-[11px] font-semibold text-sky-700">{vi ? 'Mở cho thành viên' : 'Member access'}</p>
          <p className="mt-1.5 text-2xl font-bold text-sky-800">{memberAllowedCount}</p>
          <p className="mt-0.5 text-[10px] text-sky-600/80">{vi ? 'Thành viên được phép chạy' : 'Members can execute'}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-500">{vi ? 'Thư viện phát hành' : 'Published library'}</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{library.length}</p>
          <p className="mt-0.5 text-[10px] text-slate-400">{vi ? 'Phiên bản có sẵn để liên kết' : 'Available versions'}</p>
        </div>
      </div>

      {!isOwner && (
        <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-sky-200 bg-sky-50/90 p-3.5 text-xs text-sky-800">
          <ShieldCheck className="h-4 w-4 shrink-0 text-sky-600" />
          <span>{vi ? 'Bạn đang ở chế độ Thành viên: có thể xem các quy trình được chia sẻ. Chỉ Chủ nhà mới được tạo hoặc chỉnh sửa liên kết.' : 'You can view shared workflows. Only the Owner can create or change bindings.'}</span>
        </div>
      )}

      {/* KHU VỰC THÊM LIÊN KẾT MỚI (DÀNH CHO OWNER) */}
      {isOwner && (
        <section className="mb-6 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-inset ring-sky-200/70">
                <Plus className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">{vi ? 'Thêm quy trình vào ngôi nhà' : 'Add a workflow to this home'}</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {vi ? 'Chọn một phiên bản đã phát hành từ thư viện, cấu hình tham số bản đồ và phân quyền cho thành viên.' : 'Choose a published version from the library, configure map parameters, and set member permissions.'}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {vi ? 'Phiên bản quy trình đã phát hành' : 'Published workflow version'}
                <select
                  className={`${field} mt-1.5`}
                  value={versionId}
                  onChange={e => {
                    const next = e.target.value;
                    setVersionId(next);
                    const v = library.find(item => String(item.versionId) === next);
                    setParameters(parameterValues(parameterDefinitions(v), endpoints, zones));
                  }}
                >
                  <option value="">{vi ? '— Chọn phiên bản từ thư viện —' : '— Choose published version —'}</option>
                  {library.map(v => {
                    const wfName = String(v.definitionDocument?.workflow?.name || workflowsMap[v.definitionId]?.name || `Workflow #${v.definitionId}`);
                    const paramCount = Object.keys(parameterDefinitions(v)).length;
                    return (
                      <option key={v.versionId} value={v.versionId}>
                        {wfName} · v{v.versionNo} (Version #{v.versionId}{paramCount ? ` · ${paramCount} ${vi ? 'tham số' : 'params'}` : ''})
                      </option>
                    );
                  })}
                </select>
              </label>
            </div>

            <button className={primary} disabled={busy || !versionId} onClick={() => void create()}>
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {vi ? 'Tạo liên kết ngay' : 'Create binding'}
            </button>
          </div>

          {versionId && (
            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-800">
                  {vi ? 'Tham số khởi tạo cho phiên bản đã chọn' : 'Parameters for selected version'}
                </p>
                <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200">
                  Version #{versionId}
                </span>
              </div>
              <ParameterFields
                definitions={parameterDefinitions(selectedLibraryVersion)}
                values={parameters}
                endpoints={endpoints}
                zones={zones}
                vi={vi}
                onChange={(key, value) => setParameters(prev => ({ ...prev, [key]: value }))}
              />
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100/70">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                checked={member}
                onChange={e => setMember(e.target.checked)}
              />
              <span>{vi ? 'Cho phép thành viên trong nhà khởi chạy và điều khiển nhiệm vụ từ quy trình này' : 'Allow home members to run and control missions from this binding'}</span>
            </label>

            {!library.length && !loading && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200/70">
                <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                {vi ? 'Chưa có phiên bản phát hành trong thư viện. Hãy kích hoạt một quy trình ở mục Quy trình trước.' : 'No published versions yet. Activate a workflow first.'}
              </span>
            )}
          </div>
        </section>
      )}

      {/* DANH SÁCH QUY TRÌNH ĐÃ LIÊN KẾT */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">{vi ? 'Danh sách quy trình đã liên kết' : 'Linked workflows'}</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {vi
                ? `Hiển thị ${filteredBindings.length}/${bindings.length} liên kết đang cấu hình cho ngôi nhà này.`
                : `Showing ${filteredBindings.length}/${bindings.length} bindings configured for this home.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={vi ? 'Tìm quy trình, ID...' : 'Search binding...'}
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-7 text-xs text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="inline-flex rounded-xl bg-slate-100/90 p-1">
              {([
                { key: 'ALL', vi: 'Tất cả', en: 'All' },
                { key: 'ENABLED', vi: 'Đang bật', en: 'Enabled' },
                { key: 'DISABLED', vi: 'Đã tắt', en: 'Disabled' }
              ] as const).map(tab => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    statusFilter === tab.key ? 'bg-white text-sky-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {vi ? tab.vi : tab.en}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading && !bindings.length ? (
          <Loading lang={lang} />
        ) : filteredBindings.length ? (
          <div className="space-y-3">
            {filteredBindings.map(b => {
              const libVer = library.find(item => item.versionId === b.versionId);
              const defs = parameterDefinitions(libVer);
              const values = drafts[b.bindingId]?.parameters || b.parameters || {};
              const displayName = getBindingDisplayName(b);
              const isExpanded = expandedBindingId === b.bindingId;
              const paramEntries = Object.entries(b.parameters || {});

              return (
                <article
                  key={b.bindingId}
                  className={`overflow-hidden rounded-2xl border transition ${
                    b.enabled
                      ? 'border-slate-200/90 bg-white hover:border-slate-300'
                      : 'border-slate-200/70 bg-slate-50/50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 p-4">
                    <div className="flex min-w-0 items-start gap-3.5">
                      <span
                        className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ring-inset ${
                          b.enabled
                            ? 'bg-sky-50 text-sky-600 ring-sky-200/70'
                            : 'bg-slate-100 text-slate-400 ring-slate-200'
                        }`}
                      >
                        <Compass className="h-5 w-5" />
                      </span>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{displayName}</h3>
                          <Pill active={b.enabled} label={b.enabled ? (vi ? 'Đang bật' : 'Enabled') : (vi ? 'Đã tắt' : 'Disabled')} />
                          <Pill
                            active={b.memberExecutionEnabled}
                            label={b.memberExecutionEnabled ? (vi ? 'Thành viên được chạy' : 'Members allowed') : (vi ? 'Chỉ chủ nhà' : 'Owner only')}
                          />
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500">
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-600">
                            Binding #{b.bindingId}
                          </span>
                          <span>·</span>
                          <span>{vi ? 'Quy trình' : 'Workflow'} #{b.workflowId}</span>
                          <span>·</span>
                          <span>Version #{b.versionId}</span>
                          <span>·</span>
                          <span>Revision r{b.revision}</span>
                        </div>

                        {paramEntries.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            {paramEntries.map(([k, v]) => (
                              <span
                                key={k}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-100/90 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                              >
                                <span className="text-slate-400">{k}:</span> {String(v)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {isOwner && (
                      <div className="flex flex-wrap items-center gap-2 self-center">
                        <button
                          type="button"
                          className={secondary}
                          onClick={() => setExpandedBindingId(isExpanded ? null : b.bindingId)}
                        >
                          <Pencil className="h-3.5 w-3.5 text-slate-500" />
                          {vi ? 'Cấu hình' : 'Configure'}
                          <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                        </button>
                        <button type="button" className={secondary} onClick={() => void update(b)}>
                          {b.enabled ? (vi ? 'Tạm tắt' : 'Disable') : (vi ? 'Bật lại' : 'Enable')}
                        </button>
                        {b.enabled && (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                            onClick={() =>
                              void act(
                                () => workflowApi.disableBinding(houseId!, b.bindingId),
                                vi ? 'Đã ngừng nhận nhiệm vụ mới từ liên kết.' : 'Binding disabled for new missions.'
                              ).then(ok => ok && refresh())
                            }
                          >
                            <PauseCircle className="h-3.5 w-3.5" />
                            {vi ? 'Ngừng dùng' : 'Stop using'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isOwner && isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/70 p-4">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-slate-800">
                          {vi ? 'Chỉnh sửa tham số & quyền thực thi' : 'Edit parameters & execution permissions'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setExpandedBindingId(null)}
                          className="text-xs font-medium text-slate-400 hover:text-slate-600"
                        >
                          {vi ? 'Thu gọn' : 'Collapse'}
                        </button>
                      </div>

                      <ParameterFields
                        definitions={defs}
                        values={values}
                        endpoints={endpoints}
                        zones={zones}
                        vi={vi}
                        onChange={(key, value) =>
                          setDrafts(prev => ({
                            ...prev,
                            [b.bindingId]: {
                              parameters: { ...(prev[b.bindingId]?.parameters || b.parameters || {}), [key]: value },
                              member: prev[b.bindingId]?.member ?? b.memberExecutionEnabled
                            }
                          }))
                        }
                      />

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                            checked={drafts[b.bindingId]?.member ?? b.memberExecutionEnabled}
                            onChange={e =>
                              setDrafts(prev => ({
                                ...prev,
                                [b.bindingId]: {
                                  parameters: prev[b.bindingId]?.parameters || b.parameters || {},
                                  member: e.target.checked
                                }
                              }))
                            }
                          />
                          {vi ? 'Cho phép thành viên chạy nhiệm vụ của họ' : 'Allow members to run their own missions'}
                        </label>

                        <button type="button" className={primary} onClick={() => void saveBinding(b)}>
                          <Save className="h-4 w-4" />
                          {vi ? 'Lưu cấu hình liên kết' : 'Save settings'}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/40 py-14 text-center">
            <Compass className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-700">
              {bindings.length
                ? (vi ? 'Không tìm thấy liên kết phù hợp bộ lọc' : 'No bindings match your filter')
                : (vi ? 'Nhà này chưa liên kết quy trình nào' : 'No workflows are linked to this home')}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {vi
                ? 'Hãy chọn một phiên bản đã phát hành ở khung phía trên để tạo liên kết đầu tiên.'
                : 'Select a published workflow version above to create your first binding.'}
            </p>
          </div>
        )}
      </section>
    </div>
  );
};

// ============================================================================
// 3. WORKFLOW RUNS PANEL (CHẠY QUY TRÌNH)
// ============================================================================
type RecentRunEntry = {
  runId: number;
  workflowId: number;
  workflowName?: string;
  robotId: number;
  status: string;
};

const runStatusStyle: Record<string, { vi: string; en: string; badge: string; dot: string }> = {
  QUEUED: {
    vi: 'Đang xếp hàng',
    en: 'Queued',
    badge: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
    dot: 'bg-amber-500'
  },
  RUNNING: {
    vi: 'Đang thực thi',
    en: 'Running',
    badge: 'bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-200',
    dot: 'bg-sky-500 animate-pulse'
  },
  SUCCEEDED: {
    vi: 'Hoàn thành',
    en: 'Succeeded',
    badge: 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200',
    dot: 'bg-emerald-500'
  },
  COMPLETED: {
    vi: 'Hoàn thành',
    en: 'Completed',
    badge: 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200',
    dot: 'bg-emerald-500'
  },
  FAILED: {
    vi: 'Thất bại',
    en: 'Failed',
    badge: 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-200',
    dot: 'bg-rose-500'
  },
  CANCELED: {
    vi: 'Đã hủy',
    en: 'Canceled',
    badge: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200',
    dot: 'bg-slate-400'
  },
  CANCELLED: {
    vi: 'Đã hủy',
    en: 'Canceled',
    badge: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200',
    dot: 'bg-slate-400'
  }
};

function RunStatusPill({ status, vi }: { status: string; vi: boolean }) {
  const s = runStatusStyle[status] || {
    vi: status,
    en: status,
    badge: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',
    dot: 'bg-slate-400'
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {vi ? s.vi : s.en}
    </span>
  );
}

export const WorkflowRunsPanel: React.FC<Props> = ({ lang, houseId }) => {
  const vi = viOf(lang);
  const { toasts, dismiss, setNotice, act } = useNotice();
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([]);
  const [workflowId, setWorkflowId] = useState('');
  const [robotId, setRobotId] = useState('1');
  const [runId, setRunId] = useState('');
  const [run, setRun] = useState<WorkflowRun | null>(null);
  const [history, setHistory] = useState<Record<string, unknown>[]>([]);
  const [recentRuns, setRecentRuns] = useState<RecentRunEntry[]>([]);
  const [caps, setCaps] = useState<{ catalogVersion: string; capabilities: Record<string, string[]>; owners: Record<string, string> } | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const workflowIdRef = useRef(workflowId);
  const workflowListRequestRef = useRef(0);
  const runLoadRequestRef = useRef(0);
  const capabilityRequestRef = useRef(0);
  const previousHouseRef = useRef(houseId);

  const storageKey = houseId ? `hsmibot_recent_workflow_runs_${houseId}` : '';

  useEffect(() => {
    if (!storageKey) {
      setRecentRuns([]);
      return;
    }
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRecentRuns(parsed);
      } else {
        setRecentRuns([]);
      }
    } catch {
      setRecentRuns([]);
    }
  }, [storageKey]);

  const rememberRun = useCallback((value: WorkflowRun) => {
    if (!storageKey) return;
    const wf = workflows.find(w => w.workflowId === value.workflowId);
    setRecentRuns(prev => {
      const next: RecentRunEntry[] = [
        {
          runId: value.runId,
          workflowId: value.workflowId,
          workflowName: wf?.name,
          robotId: value.robotId,
          status: value.status
        },
        ...prev.filter(item => item.runId !== value.runId)
      ].slice(0, 8);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* ignore quota errors */
      }
      return next;
    });
  }, [storageKey, workflows]);

  useEffect(() => { workflowIdRef.current = workflowId; }, [workflowId]);
  useEffect(() => {
    if (previousHouseRef.current === houseId) return;
    previousHouseRef.current = houseId;
    runLoadRequestRef.current += 1;
    capabilityRequestRef.current += 1;
    workflowIdRef.current = '';
    setWorkflowId('');
    setRobotId('1');
    setRunId('');
    setRun(null);
    setHistory([]);
    setCaps(null);
  }, [houseId]);
  useEffect(() => () => {
    runLoadRequestRef.current += 1;
    capabilityRequestRef.current += 1;
  }, []);

  const refreshDefinitions = useCallback(async () => {
    if (!houseId) {
      setWorkflows([]);
      return;
    }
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
      if (workflowListRequestRef.current === requestVersion) {
        setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load workflows.' });
      }
    } finally {
      if (workflowListRequestRef.current === requestVersion) setLoading(false);
    }
  }, [houseId, setNotice]);

  useEffect(() => {
    void refreshDefinitions();
    return () => { workflowListRequestRef.current += 1; };
  }, [refreshDefinitions]);

  const loadRun = async (id = runId) => {
    if (!id) return;
    const requestVersion = ++runLoadRequestRef.current;
    setBusy(true);
    try {
      const value = await workflowApi.getRun(Number(id));
      const rows = pageItems(await workflowApi.runHistory(Number(id), 0, 50));
      if (runLoadRequestRef.current !== requestVersion) return;
      setRun(value);
      setHistory(rows);
      setRunId(String(value.runId));
      rememberRun(value);
    } catch (e) {
      if (runLoadRequestRef.current === requestVersion) {
        setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load workflow run.' });
      }
    } finally {
      if (runLoadRequestRef.current === requestVersion) setBusy(false);
    }
  };

  const createRun = async () => {
    if (!workflowId || !robotId) return;
    setBusy(true);
    try {
      const value = await workflowApi.createRun(Number(workflowId), Number(robotId), houseId);
      setRun(value);
      setRunId(String(value.runId));
      setHistory([]);
      rememberRun(value);
      setNotice({
        ok: true,
        text: vi
          ? `Đã tạo lần chạy #${value.runId} ở trạng thái chờ.`
          : `Workflow run #${value.runId} queued.`
      });
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Không tạo được workflow run.' });
    } finally {
      setBusy(false);
    }
  };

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
    const ok = await act(() => workflowApi.runAction(targetRunId, actionType), vi ? 'Đã cập nhật trạng thái lần chạy.' : 'Run status updated.');
    if (ok) await loadRun(String(targetRunId));
    setBusy(false);
  };

  const stepStats = useMemo(() => {
    if (!run?.tasks) return { total: 0, done: 0, percent: 0 };
    let total = 0;
    let done = 0;
    for (const t of run.tasks) {
      for (const s of t.steps || []) {
        total += 1;
        if (s.status === 'SUCCEEDED' || s.status === 'COMPLETED') done += 1;
      }
    }
    return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
  }, [run]);

  if (!houseId) return <EmptyNotice lang={lang} />;

  const selectedWf = workflows.find(w => String(w.workflowId) === workflowId);

  return (
    <div className="mx-auto max-w-6xl p-5 sm:p-7">
      <ToastViewport toasts={toasts} onDismiss={dismiss} vi={vi} />
      <PageHeading
        lang={lang}
        title={vi ? 'Chạy quy trình' : 'Workflow runs'}
        subtitle={vi ? 'Tạo, kiểm soát và tra cứu chi tiết từng phiên chạy quy trình trực tiếp trên robot.' : 'Create, control, and inspect individual workflow runs on the robot.'}
        onRefresh={() => { void refreshDefinitions(); if (runId) void loadRun(runId); }}
        loading={loading || busy}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] items-start">
        {/* CỘT TRÁI: TẠO RUN & TRA CỨU CAPABILITY ROBOT */}
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
            <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-inset ring-sky-200/70">
                <Play className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">{vi ? 'Khởi tạo lần chạy mới' : 'Create a workflow run'}</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                  {vi
                    ? 'Tạo run sẽ chụp cấu hình quy trình và xếp vào hàng đợi (QUEUED). Sau đó bấm Bắt đầu để gửi lệnh xuống robot.'
                    : 'Creating a run snapshots the workflow into QUEUED status. Click Start to dispatch commands to the robot.'}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <label className="block text-xs font-semibold text-slate-700">
                {vi ? 'Chọn quy trình thực thi' : 'Workflow definition'}
                <select
                  className={`${field} mt-1.5`}
                  value={workflowId}
                  onChange={e => {
                    workflowIdRef.current = e.target.value;
                    setWorkflowId(e.target.value);
                  }}
                >
                  <option value="">{vi ? '— Chọn quy trình —' : '— Choose workflow —'}</option>
                  {workflows.map(w => (
                    <option key={w.workflowId} value={w.workflowId}>
                      {w.name} · ({w.status}) · #{w.workflowId}
                    </option>
                  ))}
                </select>
              </label>

              {selectedWf && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={selectedWf.status} vi={vi} />
                    <span className="font-semibold text-slate-700">{selectedWf.name}</span>
                  </div>
                  <span className="text-[11px] text-slate-400">v{selectedWf.versionNo} · #{selectedWf.workflowId}</span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    {vi ? 'Mã định danh Robot (Robot ID)' : 'Target Robot ID'}
                  </label>
                  <div className="flex items-center gap-1">
                    {['1', '2', '3'].map(preset => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRobotId(preset)}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                          robotId === preset
                            ? 'bg-sky-100 text-sky-700 ring-1 ring-sky-200'
                            : 'bg-slate-100 text-slate-500 hover:bg-slate-200/70'
                        }`}
                      >
                        Robot #{preset}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <input
                    className={field}
                    type="number"
                    min="1"
                    placeholder={vi ? 'Nhập ID robot (VD: 1)' : 'Enter Robot ID'}
                    value={robotId}
                    onChange={e => setRobotId(e.target.value)}
                  />
                  <button type="button" className={secondary} disabled={!robotId} onClick={() => void capability()}>
                    <Bot className="h-3.5 w-3.5 text-slate-500" />
                    {vi ? 'Kiểm tra Robot' : 'Capabilities'}
                  </button>
                </div>
              </div>

              <button
                type="button"
                className={`${primary} w-full py-2.5`}
                disabled={busy || !workflowId || !robotId}
                onClick={() => void createRun()}
              >
                {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {vi ? 'Khởi tạo lần chạy (Queue Run)' : 'Create & queue run'}
              </button>
            </div>
          </section>

          {caps && (
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-sky-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {vi ? `Khả năng Robot #${robotId}` : `Robot #${robotId} Capabilities`}
                  </h3>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                  {caps.catalogVersion}
                </span>
              </div>
              <div className="mt-3 space-y-3">
                {Object.entries(caps.capabilities || {}).map(([group, actions]) => (
                  <div key={group} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                    <p className="text-[11px] font-bold text-slate-700">{group}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(actions as string[]).map(a => (
                        <span
                          key={a}
                          className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-2xs ring-1 ring-slate-200/80"
                        >
                          <span className="font-semibold text-sky-700">{actionNames[a] || a}</span>
                          <span className="font-mono text-[10px] text-slate-400">({caps.owners?.[a] || '—'})</span>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* CỘT PHẢI: TRA CỨU & ĐIỀU KHIỂN RUN */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">{vi ? 'Giám sát & Điều khiển lần chạy' : 'Inspect & control run'}</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {vi ? 'Nhập mã Run ID hoặc chọn nhanh từ danh sách vừa tương tác bên dưới.' : 'Enter a Run ID or pick from your recently inspected runs below.'}
              </p>
            </div>
          </div>

          {/* THANH TÌM KIẾM RUN ID */}
          <div className="mt-4 flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className={`${field} pl-9`}
                type="number"
                min="1"
                placeholder={vi ? 'Nhập Run ID để tải thông tin (VD: 101)...' : 'Enter Run ID to inspect...'}
                value={runId}
                onChange={e => setRunId(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && runId) void loadRun(runId);
                }}
              />
            </div>
            <button type="button" className={primary} disabled={busy || !runId} onClick={() => void loadRun(runId)}>
              <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
              {vi ? 'Tải dữ liệu' : 'Load run'}
            </button>
          </div>

          {/* DANH SÁCH RUN GẦN ĐÂY */}
          {recentRuns.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold text-slate-400">
                {vi ? 'Gần đây:' : 'Recent:'}
              </span>
              {recentRuns.map(item => {
                const active = run?.runId === item.runId;
                return (
                  <button
                    key={item.runId}
                    type="button"
                    onClick={() => void loadRun(String(item.runId))}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      active
                        ? 'border-sky-300 bg-sky-50 text-sky-800 ring-1 ring-sky-200/70'
                        : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span>#{item.runId}</span>
                    <span className="text-[10px] font-normal text-slate-400">· {item.status}</span>
                  </button>
                );
              })}
            </div>
          )}

          {run ? (
            <div className="mt-5 space-y-5">
              {/* RUN HEADER CARD */}
              <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900">Run #{run.runId}</span>
                      <RunStatusPill status={run.status} vi={vi} />
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-500">
                      {workflows.find(w => w.workflowId === run.workflowId)?.name || `${vi ? 'Quy trình' : 'Workflow'} #${run.workflowId}`}
                      {' · '}
                      Robot #{run.robotId}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {run.status === 'QUEUED' && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700 disabled:opacity-50"
                        disabled={busy}
                        onClick={() => void action('start')}
                      >
                        <Play className="h-3.5 w-3.5" />
                        {vi ? 'Bắt đầu chạy' : 'Start run'}
                      </button>
                    )}
                    {!['SUCCEEDED', 'COMPLETED', 'FAILED', 'CANCELED', 'CANCELLED'].includes(run.status) && (
                      <>
                        <button type="button" className={secondary} disabled={busy} onClick={() => void action('reconcile')}>
                          <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
                          {vi ? 'Đối soát' : 'Reconcile'}
                        </button>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                          disabled={busy}
                          onClick={() => void action('cancel')}
                        >
                          <X className="h-3.5 w-3.5" />
                          {vi ? 'Hủy run' : 'Cancel'}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {run.errorMessage && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{run.errorMessage}</span>
                  </div>
                )}

                {stepStats.total > 0 && (
                  <div className="mt-4 border-t border-slate-200/70 pt-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600">
                        {vi ? 'Tiến độ hoàn thành bước' : 'Step completion progress'}
                      </span>
                      <span className="font-bold text-slate-800">
                        {stepStats.done}/{stepStats.total} {vi ? 'bước' : 'steps'} ({stepStats.percent}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className="h-full rounded-full bg-sky-600 transition-all duration-300"
                        style={{ width: `${stepStats.percent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* DANH SÁCH TASK & STEP CỦA RUN */}
              <div>
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  {vi ? 'Chi tiết thực thi từng công việc (Tasks & Steps)' : 'Task & Step Execution'}
                </h3>
                {run.tasks?.length ? (
                  <div className="space-y-2.5">
                    {run.tasks.map((task, idx) => (
                      <details key={task.taskRunId} open className="group overflow-hidden rounded-xl border border-slate-200/90 bg-white">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 bg-slate-50/80 px-3.5 py-2.5 text-xs font-bold text-slate-800">
                          <div className="flex items-center gap-2">
                            <span className="grid h-5 w-5 place-items-center rounded-md bg-slate-800 text-[10px] font-bold text-white">
                              {idx + 1}
                            </span>
                            <span>Task #{task.workflowTaskId}</span>
                            <RunStatusPill status={task.status} vi={vi} />
                          </div>
                          <ChevronDown className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-180" />
                        </summary>
                        <div className="divide-y divide-slate-100 border-t border-slate-100">
                          {task.steps?.map((step, sIdx) => (
                            <div key={step.stepRunId} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11px] font-semibold text-slate-400">{sIdx + 1}.</span>
                                <span className="font-semibold text-slate-800">
                                  {actionNames[step.action] || step.action}
                                </span>
                                <span className="font-mono text-[10px] text-slate-400">#{step.stepRunId}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                {step.errorMessage && (
                                  <span className="rounded bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                                    {step.errorMessage}
                                  </span>
                                )}
                                <RunStatusPill status={step.status} vi={vi} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </details>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
                    {vi ? 'Lần chạy này chưa có dữ liệu bước thực thi.' : 'No task/step execution records for this run.'}
                  </p>
                )}
              </div>

              {/* LỊCH SỬ CHUYỂN TRẠNG THÁI RUN */}
              <div>
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  {vi ? 'Nhật ký chuyển trạng thái (Run History)' : 'Run State History'}
                </h3>
                {history.length ? (
                  <div className="max-h-60 space-y-2 overflow-y-auto rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
                    {history.map((h, i) => (
                      <div
                        key={String(h.historyId || i)}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/60 bg-white px-3 py-2 text-xs shadow-2xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-sky-50 px-2 py-0.5 font-semibold text-sky-700">
                            {String(h.eventType || h.toStatus || 'EVENT')}
                          </span>
                          {(h.fromStatus || h.toStatus) ? (
                            <span className="font-mono text-[11px] text-slate-600">
                              {String(h.fromStatus || '—')} → <strong className="text-slate-900">{String(h.toStatus || '—')}</strong>
                            </span>
                          ) : null}
                        </div>
                        <time className="font-mono text-[11px] text-slate-400">{String(h.occurredAt || '')}</time>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
                    {vi ? 'Chưa có nhật ký lịch sử cho lần chạy này.' : 'No history events recorded yet.'}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/40 px-6 py-16 text-center">
              <Activity className="h-9 w-9 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                {vi ? 'Chưa chọn lần chạy nào để giám sát' : 'No workflow run selected'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                {vi
                  ? 'Khởi tạo một lần chạy mới ở cột bên trái hoặc nhập mã Run ID vào ô tìm kiếm phía trên để xem tiến trình chi tiết.'
                  : 'Create a new run on the left or enter a Run ID above to inspect its live progress and state history.'}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

// ============================================================================
// 4. WORKFLOW EVENTS PANEL (SỰ KIỆN QUY TRÌNH REALTIME)
// ============================================================================
export const WorkflowEventsPanel: React.FC<Props> = ({ lang, houseId }) => {
  const vi = viOf(lang);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [events, setEvents] = useState<Array<{ id?: string; event?: string; data: string; receivedAt: string }>>([]);
  const [retry, setRetry] = useState(0);
  const [paused, setPaused] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const pausedRef = useRef(paused);
  const lastEventIdRef = useRef('');

  useEffect(() => { pausedRef.current = paused; }, [paused]);

  useEffect(() => {
    lastEventIdRef.current = '';
    setEvents([]);
  }, [houseId]);

  useEffect(() => {
    if (!houseId) return;
    const controller = new AbortController();
    setConnected(false);
    setError('');
    workflowApi
      .streamEvents(
        houseId,
        controller.signal,
        event => {
          if (controller.signal.aborted) return;
          if (event.id) lastEventIdRef.current = event.id;
          if (pausedRef.current) return;
          const now = new Date().toLocaleTimeString(vi ? 'vi-VN' : 'en-US', { hour12: false });
          setEvents(prev => [{ ...event, receivedAt: now }, ...prev].slice(0, 100));
        },
        lastEventIdRef.current,
        () => {
          if (!controller.signal.aborted) setConnected(true);
        }
      )
      .then(() => {
        if (!controller.signal.aborted) setConnected(false);
      })
      .catch(e => {
        if (!controller.signal.aborted) {
          setConnected(false);
          setError(e instanceof Error ? e.message : 'Connection failed');
        }
      });
    return () => controller.abort();
  }, [houseId, retry, vi]);

  const filteredEvents = useMemo(() => {
    if (!searchQuery.trim()) return events;
    const q = searchQuery.trim().toLowerCase();
    return events.filter(ev =>
      (ev.event || '').toLowerCase().includes(q) ||
      (ev.id || '').toLowerCase().includes(q) ||
      ev.data.toLowerCase().includes(q)
    );
  }, [events, searchQuery]);

  if (!houseId) return (
    <div className="mx-auto max-w-5xl p-5 sm:p-7">
      <EmptyNotice lang={lang} />
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl p-5 sm:p-7">
      <PageHeading
        lang={lang}
        title={vi ? 'Sự kiện quy trình realtime' : 'Live workflow events'}
        subtitle={vi ? 'Theo dõi trực tiếp luồng sự kiện SSE từ Backend khi quy trình hoặc lần chạy thay đổi trạng thái.' : 'Monitor real-time SSE workflow state changes streamed directly from the backend.'}
        onRefresh={() => setRetry(x => x + 1)}
        loading={false}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={secondary}
              onClick={() => setPaused(p => !p)}
            >
              {paused ? <Play className="h-3.5 w-3.5 text-emerald-600" /> : <PauseCircle className="h-3.5 w-3.5 text-amber-600" />}
              {paused ? (vi ? 'Tiếp tục nhận' : 'Resume stream') : (vi ? 'Tạm dừng màn hình' : 'Pause stream')}
            </button>
            <button
              type="button"
              className={secondary}
              disabled={!events.length}
              onClick={() => setEvents([])}
            >
              <Trash2 className="h-3.5 w-3.5 text-slate-500" />
              {vi ? 'Xóa danh sách' : 'Clear'}
            </button>
          </div>
        }
      />

      {/* THANH TRẠNG THÁI KẾT NỐI & BỘ LỌC */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
              connected
                ? 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200'
                : error
                  ? 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-200'
                  : 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${connected ? 'animate-pulse text-emerald-600' : ''}`} />
            {connected
              ? (paused ? (vi ? 'Đã kết nối (Đang tạm dừng hiển thị)' : 'Connected (Paused)') : (vi ? 'Đang nhận sự kiện trực tiếp' : 'Receiving live events'))
              : error || (vi ? 'Đang kết nối luồng SSE…' : 'Connecting to SSE stream…')}
          </span>

          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
            {filteredEvents.length}/{events.length} {vi ? 'sự kiện' : 'events'}
          </span>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={vi ? 'Lọc theo loại sự kiện, ID, nội dung...' : 'Filter events...'}
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-7 text-xs text-slate-800 outline-none transition focus:border-sky-500 focus:bg-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {filteredEvents.length ? (
        <div className="space-y-3">
          {filteredEvents.map((event, i) => {
            let parsedObj: Record<string, unknown> | null = null;
            let formattedJson = event.data;
            try {
              const p = JSON.parse(event.data);
              if (p && typeof p === 'object') parsedObj = p as Record<string, unknown>;
              formattedJson = JSON.stringify(p, null, 2);
            } catch {
              /* raw text */
            }

            return (
              <article key={`${event.id || 'x'}-${i}`} className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-800 ring-1 ring-inset ring-sky-200/80">
                      <Activity className="h-3.5 w-3.5 text-sky-600" />
                      {event.event || 'workflow-event'}
                    </span>
                    {event.id && (
                      <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200">
                        #{event.id}
                      </span>
                    )}
                    {parsedObj?.status ? (
                      <RunStatusPill status={String(parsedObj.status)} vi={vi} />
                    ) : null}
                    {parsedObj?.workflowId != null ? (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        Workflow #{String(parsedObj.workflowId)}
                      </span>
                    ) : null}
                    {parsedObj?.runId != null ? (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        Run #{String(parsedObj.runId)}
                      </span>
                    ) : null}
                  </div>
                  <time className="font-mono text-[11px] text-slate-400">{event.receivedAt}</time>
                </div>
                <pre className="max-h-60 overflow-auto bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-200">
                  {formattedJson}
                </pre>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
          <Radio className="h-9 w-9 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            {events.length
              ? (vi ? 'Không có sự kiện nào khớp với từ khóa tìm kiếm' : 'No events match your filter')
              : (vi ? 'Đang lắng nghe sự kiện realtime từ Backend…' : 'Listening for live workflow events…')}
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            {vi
              ? 'Khi một quy trình được kích hoạt, khởi chạy hoặc chuyển bước trên robot, bản tin sự kiện sẽ tự động hiển thị tại đây.'
              : 'Events will appear here automatically whenever a workflow or run changes state.'}
          </p>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// DIALOGS & SUB-COMPONENTS
// ============================================================================
function WorkflowMetadataDialog({
  mode,
  form,
  saving,
  vi,
  onChange,
  onClose,
  onSave
}: {
  mode: 'new' | 'edit';
  form: WorkflowWrite;
  saving: boolean;
  vi: boolean;
  onChange: (next: WorkflowWrite) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-[2px]"
      role="presentation"
      onMouseDown={e => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="workflow-meta-dialog-title"
        className="my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-950/20"
      >
        <header className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 id="workflow-meta-dialog-title" className="text-base font-bold text-slate-900">
              {mode === 'edit' ? (vi ? 'Chỉnh sửa thông tin quy trình' : 'Edit workflow details') : (vi ? 'Tạo quy trình mới' : 'Create new workflow')}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {mode === 'edit'
                ? (vi ? 'Cập nhật tên, phân loại và mô tả cho bản nháp quy trình.' : 'Update the name, category, and description of this draft workflow.')
                : (vi ? 'Khởi tạo quy trình ở trạng thái Bản nháp (DRAFT) để bắt đầu thêm công việc và bước.' : 'Create a draft workflow to start adding tasks and steps.')}
            </p>
          </div>
          <button
            type="button"
            aria-label={vi ? 'Đóng' : 'Close'}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="space-y-4 px-5 py-5">
          <label className="block text-xs font-semibold text-slate-700">
            {vi ? 'Tên quy trình' : 'Workflow name'}
            <input
              className={`${field} mt-1.5`}
              maxLength={255}
              placeholder={vi ? 'Ví dụ: Tuần tra an ninh ban đêm' : 'Example: Night security patrol'}
              value={form.name}
              disabled={saving}
              onChange={e => onChange({ ...form, name: e.target.value })}
              autoFocus
            />
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            {vi ? 'Loại quy trình' : 'Workflow type'}
            <select
              className={`${field} mt-1.5`}
              value={form.workflowType}
              disabled={saving}
              onChange={e => onChange({ ...form, workflowType: e.target.value })}
            >
              <option value="PATROL">{vi ? 'Tuần tra (PATROL)' : 'Patrol (PATROL)'}</option>
              <option value="NAVIGATION">{vi ? 'Điều hướng (NAVIGATION)' : 'Navigation (NAVIGATION)'}</option>
              <option value="INSPECTION">{vi ? 'Kiểm tra (INSPECTION)' : 'Inspection (INSPECTION)'}</option>
            </select>
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            {vi ? 'Mô tả chi tiết' : 'Description'}
            <textarea
              rows={3}
              maxLength={2000}
              placeholder={vi ? 'Mô tả mục tiêu hoặc phạm vi hoạt động của quy trình...' : 'Describe the purpose of this workflow...'}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
              value={form.description}
              disabled={saving}
              onChange={e => onChange({ ...form, description: e.target.value })}
            />
          </label>

          <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
            {vi
              ? 'Cấu hình biến nâng cao được để trống mặc định theo hợp đồng Workflow v1 của Backend.'
              : 'Advanced variable contracts are left empty by default to match the backend Workflow v1 contract.'}
          </p>
        </div>

        <footer className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button type="button" className={secondary} disabled={saving} onClick={onClose}>
            {vi ? 'Hủy' : 'Cancel'}
          </button>
          <button type="button" className={primary} disabled={saving || !form.name.trim()} onClick={onSave}>
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? (vi ? 'Đang lưu…' : 'Saving…') : (vi ? 'Lưu quy trình' : 'Save workflow')}
          </button>
        </footer>
      </section>
    </div>
  );
}

function StepEditorDialog({
  draft,
  endpoints,
  zones,
  stepTypes,
  actions: fallbackNavigateActions,
  pathPatterns,
  maxSpeedLimit,
  vi,
  saving,
  onChange,
  onClose,
  onSave
}: {
  draft: StepEditorDraft;
  endpoints: EndpointView[];
  zones: ZoneView[];
  stepTypes: StepTypeCatalogItem[];
  actions: StepTypeAction[];
  pathPatterns: string[];
  maxSpeedLimit: number;
  vi: boolean;
  saving: boolean;
  onChange: (draft: StepEditorDraft) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const defaultActionsByStepType: Record<StepEditorDraft['stepType'], StepEditorDraft['action'][]> = {
    NAVIGATE: ['MOVE_TO_POINT', 'PATROL_ZONE', 'DOCK'],
    CONDITION: ['WAIT', 'CHECK_IF'],
    SENSE_AND_DETECT: ['READ_ENVIRONMENT', 'ANALYZE_VISION'],
    EXECUTE_ACTION: ['CAPTURE_MEDIA', 'PLAY_AUDIO', 'RECEIVE_COMMAND'],
    NOTIFY: ['LOG_EVENT', 'PUSH_ALERT']
  };
  const executableActionsSet = new Set([
    'MOVE_TO_POINT',
    'WAIT',
    'CHECK_IF',
    'READ_ENVIRONMENT',
    'ANALYZE_VISION',
    'PLAY_AUDIO',
    'CAPTURE_MEDIA',
    'LOG_EVENT',
    'PUSH_ALERT'
  ]);

  const currentTypeItem = stepTypes.find(item => item.stepType === draft.stepType);
  const catalogActions = currentTypeItem?.actions?.length
    ? currentTypeItem.actions
    : (draft.stepType === 'NAVIGATE' ? fallbackNavigateActions : []);
  const availableActionCodes = catalogActions.length
    ? catalogActions.map(a => a.action as StepEditorDraft['action'])
    : defaultActionsByStepType[draft.stepType] || ['MOVE_TO_POINT'];

  const isZone = draft.action === 'PATROL_ZONE';
  const isNavEndpoint = draft.action === 'MOVE_TO_POINT' || draft.action === 'DOCK';
  const selectedZone = zones.find(zone => zone.zoneKey === draft.zoneKey);
  const selectedAction = catalogActions.find(action => action.action === draft.action);
  const isExecutable = selectedAction ? selectedAction.executable : executableActionsSet.has(draft.action);
  const fieldDefinition = (name: string) => selectedAction?.fields?.find(item => item.name === name);
  const speedDefinition = fieldDefinition('max_speed');
  const patternDefinition = fieldDefinition('path_pattern');
  const coverageDefinition = fieldDefinition('coverage_required');
  const availablePatterns = patternDefinition?.allowedValues?.length ? patternDefinition.allowedValues : pathPatterns;
  const set = <K extends keyof StepEditorDraft>(key: K, value: StepEditorDraft[K]) => onChange({ ...draft, [key]: value });

  const handleStepTypeChange = (nextStepType: StepEditorDraft['stepType']) => {
    const typeItem = stepTypes.find(item => item.stepType === nextStepType);
    const nextActions = typeItem?.actions?.map(a => a.action as StepEditorDraft['action']) || defaultActionsByStepType[nextStepType];
    const preferredAction = nextActions.find(a => executableActionsSet.has(a)) || nextActions[0] || 'MOVE_TO_POINT';
    const defaultTimeout =
      preferredAction === 'ANALYZE_VISION' ? 15
      : preferredAction === 'WAIT' || preferredAction === 'CHECK_IF' ? 10
      : preferredAction === 'CAPTURE_MEDIA' ? 45
      : preferredAction === 'MOVE_TO_POINT' ? 90
      : 30;
    onChange({
      ...draft,
      stepType: nextStepType,
      action: preferredAction,
      timeoutSeconds: defaultTimeout,
      name: draft.stepId ? draft.name : (actionNames[preferredAction] || draft.name)
    });
  };

  const handleActionChange = (nextAction: StepEditorDraft['action']) => {
    const defaultTimeout =
      nextAction === 'ANALYZE_VISION' ? 15
      : nextAction === 'WAIT' || nextAction === 'CHECK_IF' ? 10
      : nextAction === 'CAPTURE_MEDIA' ? 45
      : nextAction === 'MOVE_TO_POINT' ? 90
      : 30;
    onChange({
      ...draft,
      action: nextAction,
      timeoutSeconds: defaultTimeout,
      name: draft.stepId ? draft.name : (actionNames[nextAction] || draft.name)
    });
  };

  const toggleSensor = (sensor: string) => {
    const exists = draft.sensors.includes(sensor);
    const next = exists ? draft.sensors.filter(s => s !== sensor) : [...draft.sensors, sensor];
    set('sensors', next);
  };

  const isSaveDisabled =
    saving ||
    !draft.name.trim() ||
    (isZone && !draft.zoneKey) ||
    (isNavEndpoint && !draft.endpointKey) ||
    (draft.action === 'READ_ENVIRONMENT' && draft.sensors.length === 0) ||
    (draft.action === 'PLAY_AUDIO' && draft.audioMode === 'TTS' && !draft.audioContent.trim()) ||
    (draft.action === 'LOG_EVENT' && (!draft.eventType.trim() || !draft.eventDescription.trim())) ||
    (draft.action === 'PUSH_ALERT' && (!draft.alertType.trim() || !draft.alertMessage.trim()));

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-[2px]"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="step-editor-title"
        className="my-auto w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-950/20"
      >
        <header className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 id="step-editor-title" className="text-base font-bold text-slate-900">
              {draft.stepId ? (vi ? 'Chỉnh sửa bước thực hiện' : 'Edit step') : (vi ? 'Thêm bước vào công việc' : 'Add workflow step')}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {vi ? 'Hỗ trợ đầy đủ 9 thao tác thực thi đa bước MQTT v2 trên Robot & Backend.' : 'Supports all 9 executable Multi-Step MQTT v2 Robot & Backend actions.'}
            </p>
          </div>
          <button
            type="button"
            aria-label={vi ? 'Đóng' : 'Close'}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto px-5 py-5">
          <label className="block text-xs font-semibold text-slate-700">
            {vi ? 'Tên bước' : 'Step name'}
            <input
              className={`${field} mt-1.5`}
              maxLength={255}
              value={draft.name}
              onChange={event => set('name', event.target.value)}
              placeholder={vi ? 'Ví dụ: Đi tới phòng khách / Chụp ảnh bằng chứng' : 'Example: Go to living room / Capture snapshot'}
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              {vi ? 'Nhóm bước (Step Type)' : 'Step type'}
              <select
                className={`${field} mt-1.5`}
                value={draft.stepType}
                disabled={saving}
                onChange={event => handleStepTypeChange(event.target.value as StepEditorDraft['stepType'])}
              >
                {(['NAVIGATE', 'CONDITION', 'SENSE_AND_DETECT', 'EXECUTE_ACTION', 'NOTIFY'] as const).map(st => {
                  const item = stepTypes.find(x => x.stepType === st);
                  const fallbackLabel: Record<string, string> = {
                    NAVIGATE: vi ? 'Điều hướng' : 'Navigation',
                    CONDITION: vi ? 'Điều kiện & Chờ' : 'Condition & Wait',
                    SENSE_AND_DETECT: vi ? 'Cảm biến & AI Vision' : 'Sense & AI Vision',
                    EXECUTE_ACTION: vi ? 'Hành động Robot (Media/TTS)' : 'Execute Action (Media/TTS)',
                    NOTIFY: vi ? 'Sự kiện & Cảnh báo' : 'Notify & Alert'
                  };
                  return (
                    <option key={st} value={st}>
                      {item?.displayName || fallbackLabel[st]} · {st}
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              {vi ? 'Thao tác hành động (Action)' : 'Action'}
              <select
                className={`${field} mt-1.5`}
                value={draft.action}
                disabled={saving}
                onChange={event => handleActionChange(event.target.value as StepEditorDraft['action'])}
              >
                {availableActionCodes.map(actCode => (
                  <option key={actCode} value={actCode}>
                    {actionNames[actCode] || actCode} · {actCode}
                    {!executableActionsSet.has(actCode) ? (vi ? ' (Bản nháp)' : ' (Draft)') : ''}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-[10px] leading-4 text-slate-500">
                {selectedAction?.description || (vi ? 'Tác vụ đồng bộ từ danh mục Backend v2.' : 'Action synced from Backend v2 catalog.')}
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px]">
            <span className="font-mono font-semibold text-slate-600">
              {selectedAction?.owner || (['CHECK_IF', 'LOG_EVENT', 'PUSH_ALERT'].includes(draft.action) ? 'BACKEND' : 'ROBOT')}
            </span>
            <span
              className={`rounded-md px-2 py-0.5 font-semibold ${
                isExecutable ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
              }`}
            >
              {isExecutable ? (vi ? 'Thực thi được (Handler v2)' : 'Executable (Handler v2)') : (vi ? 'Chỉ lưu nháp (Chưa có handler)' : 'Draft only (No handler)')}
            </span>
          </div>

          {/* 1. NAVIGATE: PATROL_ZONE */}
          {isZone && (
            <>
              <label className="block text-xs font-semibold text-slate-700">
                {vi ? 'Khu vực tuần tra' : 'Patrol zone'}
                <select className={`${field} mt-1.5`} value={draft.zoneKey} onChange={event => set('zoneKey', event.target.value)}>
                  <option value="">{vi ? 'Chọn khu vực trên bản đồ' : 'Choose a map zone'}</option>
                  {zones.map(zone => (
                    <option key={zone.zoneId} value={zone.zoneKey}>
                      {zone.name} · {zone.zoneKey}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Kiểu đường đi' : 'Path pattern'}
                  <select
                    className={`${field} mt-1.5`}
                    value={draft.pathPattern}
                    onChange={event => set('pathPattern', event.target.value as StepEditorDraft['pathPattern'])}
                  >
                    {availablePatterns.map(pattern => (
                      <option key={pattern} value={pattern} disabled={pattern === 'WALL_FOLLOWING' && !selectedZone?.wallFollowingEnabled}>
                        {pattern}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Mức bao phủ mục tiêu (%)' : 'Target coverage (%)'}
                  <input
                    className={`${field} mt-1.5`}
                    type="number"
                    min={coverageDefinition?.minimum ?? 1}
                    max={coverageDefinition?.maximum ?? 100}
                    step="1"
                    value={draft.coverageRequired}
                    onChange={event => set('coverageRequired', Number(event.target.value))}
                  />
                </label>
              </div>
            </>
          )}

          {/* 2. NAVIGATE: MOVE_TO_POINT / DOCK */}
          {isNavEndpoint && (
            <label className="block text-xs font-semibold text-slate-700">
              {vi ? (draft.action === 'DOCK' ? 'Điểm đỗ (Endpoint)' : 'Điểm đến trên bản đồ (Endpoint)') : draft.action === 'DOCK' ? 'Dock destination' : 'Map destination'}
              <select className={`${field} mt-1.5`} value={draft.endpointKey} onChange={event => set('endpointKey', event.target.value)}>
                <option value="">{vi ? 'Chọn điểm trên bản đồ' : 'Choose a map endpoint'}</option>
                {endpoints.map(endpoint => (
                  <option key={endpoint.endpointId} value={endpoint.endpointKey}>
                    {endpoint.name} · {endpoint.endpointKey}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Speed & Timeout for NAVIGATE */}
          {draft.stepType === 'NAVIGATE' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-700">
                {vi ? 'Tốc độ tối đa (m/s)' : 'Maximum speed (m/s)'}
                <input
                  className={`${field} mt-1.5`}
                  type="number"
                  min={speedDefinition?.minimum ?? 0.01}
                  max={Math.min(speedDefinition?.maximum ?? maxSpeedLimit, maxSpeedLimit)}
                  step="0.01"
                  value={draft.maxSpeed}
                  onChange={event => set('maxSpeed', Number(event.target.value))}
                />
                <span className="mt-1 block text-[10px] text-slate-500">
                  {vi ? `Giới hạn BE: <= ${maxSpeedLimit.toFixed(2)} m/s.` : `Backend limit: <= ${maxSpeedLimit.toFixed(2)} m/s.`}
                </span>
              </label>
              <label className="text-xs font-semibold text-slate-700">
                {vi ? 'Thời gian chờ tối đa (giây)' : 'Timeout (seconds)'}
                <input
                  className={`${field} mt-1.5`}
                  type="number"
                  min="1"
                  max={draft.action === 'MOVE_TO_POINT' ? 120 : 86400}
                  step="1"
                  value={draft.timeoutSeconds}
                  onChange={event => set('timeoutSeconds', Number(event.target.value))}
                />
                {draft.action === 'MOVE_TO_POINT' && (
                  <span className="mt-1 block text-[10px] text-slate-500">
                    {vi ? 'MOVE_TO_POINT hỗ trợ tối đa 120 giây.' : 'MOVE_TO_POINT max 120 seconds.'}
                  </span>
                )}
              </label>
            </div>
          )}

          {/* 3. CONDITION: WAIT */}
          {draft.action === 'WAIT' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-700">
              <p className="font-semibold text-slate-800">
                {vi ? 'Chờ ổn định tại chỗ (WAIT — 1 giây)' : 'Hold position (WAIT — 1 second)'}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {vi
                  ? 'Theo hợp đồng WaitHandler v2, bước WAIT dừng chờ đúng 1 giây trên Robot với retryCount = 0.'
                  : 'Per WaitHandler v2 contract, WAIT pauses for 1 second on the robot with retryCount = 0.'}
              </p>
            </div>
          )}

          {/* 4. CONDITION: CHECK_IF */}
          {draft.action === 'CHECK_IF' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Biến kiểm tra (leftOperand)' : 'Left operand'}
                  <input
                    className={`${field} mt-1`}
                    value={draft.leftOperand}
                    onChange={e => set('leftOperand', e.target.value)}
                    placeholder="detected, smoke, temperature..."
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Toán tử (operator)' : 'Operator'}
                  <select
                    className={`${field} mt-1`}
                    value={draft.operator}
                    onChange={e => set('operator', e.target.value as StepEditorDraft['operator'])}
                  >
                    {(['EQ', 'NE', 'GT', 'GTE', 'LT', 'LTE', 'IN', 'NOT_IN'] as const).map(op => (
                      <option key={op} value={op}>{op}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Giá trị so sánh (rightOperand)' : 'Right operand'}
                  <input
                    className={`${field} mt-1`}
                    value={draft.rightOperand}
                    onChange={e => set('rightOperand', e.target.value)}
                    placeholder="true, false, 50..."
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[10px]">
                <span className="text-slate-400">{vi ? 'Gợi ý biến từ bước trước:' : 'Suggested fields:'}</span>
                {['detected', 'unknown_person', 'count', 'smoke', 'temperature', 'humidity', 'air_quality_raw'].map(key => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => set('leftOperand', key)}
                    className="rounded bg-white px-2 py-0.5 font-mono text-sky-700 ring-1 ring-slate-200 hover:bg-sky-50"
                  >
                    {key}
                  </button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Khi ĐÚNG (onTrue)' : 'When TRUE (onTrue)'}
                  <input
                    className={`${field} mt-1`}
                    value={draft.onTrue}
                    onChange={e => set('onTrue', e.target.value)}
                    placeholder="CONTINUE, END, FAIL hoặc tên bước sau"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Khi SAI (onFalse)' : 'When FALSE (onFalse)'}
                  <input
                    className={`${field} mt-1`}
                    value={draft.onFalse}
                    onChange={e => set('onFalse', e.target.value)}
                    placeholder="CONTINUE, END, FAIL hoặc tên bước sau"
                  />
                </label>
              </div>
            </div>
          )}

          {/* 5. SENSE_AND_DETECT: READ_ENVIRONMENT */}
          {draft.action === 'READ_ENVIRONMENT' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div>
                <p className="text-xs font-semibold text-slate-700">
                  {vi ? 'Cảm biến cần đọc (sensors)' : 'Sensors to read'}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(['SMOKE', 'TEMPERATURE', 'HUMIDITY', 'AIR_QUALITY'] as const).map(sensor => {
                    const checked = draft.sensors.includes(sensor);
                    return (
                      <label
                        key={sensor}
                        className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                          checked ? 'border-sky-300 bg-sky-50 text-sky-900' : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSensor(sensor)}
                          className="rounded text-sky-600"
                        />
                        <span>{sensor}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Thời lượng đọc (1–60s)' : 'Duration (1–60s)'}
                  <input
                    className={`${field} mt-1`}
                    type="number"
                    min="1"
                    max="60"
                    value={draft.envDurationSeconds}
                    onChange={e => set('envDurationSeconds', Number(e.target.value))}
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Chu kỳ lấy mẫu (ms)' : 'Sample interval (ms)'}
                  <input
                    className={`${field} mt-1`}
                    type="number"
                    min="100"
                    max="10000"
                    step="100"
                    value={draft.sampleIntervalMs}
                    onChange={e => set('sampleIntervalMs', Number(e.target.value))}
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Timeout bước (giây)' : 'Step timeout (s)'}
                  <input
                    className={`${field} mt-1`}
                    type="number"
                    min="5"
                    max="120"
                    value={draft.timeoutSeconds}
                    onChange={e => set('timeoutSeconds', Number(e.target.value))}
                  />
                </label>
              </div>
            </div>
          )}

          {/* 6. SENSE_AND_DETECT: ANALYZE_VISION */}
          {draft.action === 'ANALYZE_VISION' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Chế độ phân tích AI (mode)' : 'Vision mode'}
                  <select
                    className={`${field} mt-1`}
                    value={draft.visionMode}
                    onChange={e => set('visionMode', e.target.value as StepEditorDraft['visionMode'])}
                  >
                    <option value="PERSON_DETECTION">{vi ? 'Phát hiện người (PERSON_DETECTION)' : 'PERSON_DETECTION'}</option>
                    <option value="FACE_DETECTION">{vi ? 'Phát hiện khuôn mặt (FACE_DETECTION)' : 'FACE_DETECTION'}</option>
                    <option value="FACE_RECOGNITION">{vi ? 'Nhận diện thành viên (FACE_RECOGNITION)' : 'FACE_RECOGNITION'}</option>
                    <option value="MOTION">{vi ? 'Phát hiện chuyển động (MOTION)' : 'MOTION'}</option>
                  </select>
                </label>
                {draft.visionMode !== 'MOTION' && (
                  <label className="text-xs font-semibold text-slate-700">
                    {vi ? 'Độ tin cậy tối thiểu (0.0–1.0)' : 'Min confidence (0.0–1.0)'}
                    <input
                      className={`${field} mt-1`}
                      type="number"
                      min="0"
                      max="1"
                      step="0.05"
                      value={draft.minConfidence}
                      onChange={e => set('minConfidence', Number(e.target.value))}
                    />
                  </label>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Tuổi mẫu tối đa (1–10s)' : 'Max sample age (1–10s)'}
                  <input
                    className={`${field} mt-1`}
                    type="number"
                    min="1"
                    max="10"
                    value={draft.maxAgeSeconds}
                    onChange={e => set('maxAgeSeconds', Number(e.target.value))}
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Timeout bước (1–30s)' : 'Step timeout (1–30s)'}
                  <input
                    className={`${field} mt-1`}
                    type="number"
                    min="1"
                    max="30"
                    value={Math.min(30, draft.timeoutSeconds)}
                    onChange={e => set('timeoutSeconds', Number(e.target.value))}
                  />
                </label>
              </div>
            </div>
          )}

          {/* 7. EXECUTE_ACTION: CAPTURE_MEDIA */}
          {draft.action === 'CAPTURE_MEDIA' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Chế độ ghi hình (mode)' : 'Capture mode'}
                  <select
                    className={`${field} mt-1`}
                    value={draft.captureMode}
                    onChange={e => set('captureMode', e.target.value as StepEditorDraft['captureMode'])}
                  >
                    <option value="SNAPSHOT">{vi ? 'Chụp ảnh JPEG (SNAPSHOT)' : 'Photo (SNAPSHOT)'}</option>
                    <option value="VIDEO">{vi ? 'Quay video MP4/WebM (VIDEO)' : 'Video clip (VIDEO)'}</option>
                  </select>
                </label>
                {draft.captureMode === 'VIDEO' && (
                  <label className="text-xs font-semibold text-slate-700">
                    {vi ? 'Thời lượng video (1–15 giây)' : 'Video duration (1–15s)'}
                    <input
                      className={`${field} mt-1`}
                      type="number"
                      min="1"
                      max="15"
                      value={draft.captureDurationSeconds}
                      onChange={e => set('captureDurationSeconds', Number(e.target.value))}
                    />
                  </label>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {vi
                  ? 'Robot sẽ chụp/quay từ camera `/aurora/rgb/image_raw` và tự động tải lên kho lưu trữ riêng tư của Nhà.'
                  : 'Robot captures from `/aurora/rgb/image_raw` and uploads to private House storage.'}
              </p>
            </div>
          )}

          {/* 8. EXECUTE_ACTION: PLAY_AUDIO */}
          {draft.action === 'PLAY_AUDIO' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <label className="block text-xs font-semibold text-slate-700">
                {vi ? 'Chế độ âm thanh (mode)' : 'Audio mode'}
                <select
                  className={`${field} mt-1`}
                  value={draft.audioMode}
                  onChange={e => set('audioMode', e.target.value as StepEditorDraft['audioMode'])}
                >
                  <option value="TTS">{vi ? 'Phát giọng nói (TTS — Hỗ trợ chạy thật)' : 'Text-to-Speech (TTS — Executable)'}</option>
                  <option value="SIREN">{vi ? 'Còi báo động (SIREN — Chỉ lưu nháp)' : 'Siren (SIREN — Draft only)'}</option>
                </select>
              </label>
              {draft.audioMode === 'TTS' && (
                <label className="block text-xs font-semibold text-slate-700">
                  {vi ? 'Nội dung phát loa (1–200 ký tự)' : 'Speech content (1–200 chars)'}
                  <input
                    className={`${field} mt-1`}
                    maxLength={200}
                    value={draft.audioContent}
                    onChange={e => set('audioContent', e.target.value)}
                    placeholder={vi ? 'Nhập câu thông báo robot sẽ đọc...' : 'Enter text for the robot to speak...'}
                  />
                </label>
              )}
            </div>
          )}

          {/* 9. NOTIFY: LOG_EVENT */}
          {draft.action === 'LOG_EVENT' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Mã loại sự kiện (eventType)' : 'Event type'}
                  <input
                    className={`${field} mt-1 font-mono`}
                    value={draft.eventType}
                    onChange={e => set('eventType', e.target.value.toUpperCase())}
                    placeholder="PATROL_CHECKPOINT"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Mức độ (severity)' : 'Severity'}
                  <select
                    className={`${field} mt-1`}
                    value={draft.severity}
                    onChange={e => set('severity', e.target.value as StepEditorDraft['severity'])}
                  >
                    {(['INFO', 'LOW', 'MEDIUM', 'HIGH', 'WARNING', 'CRITICAL'] as const).map(sev => (
                      <option key={sev} value={sev}>{sev}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block text-xs font-semibold text-slate-700">
                {vi ? 'Tiêu đề sự kiện (tùy chọn)' : 'Event title (optional)'}
                <input
                  className={`${field} mt-1`}
                  maxLength={200}
                  value={draft.eventTitle}
                  onChange={e => set('eventTitle', e.target.value)}
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                {vi ? 'Mô tả sự kiện (bắt buộc)' : 'Event description'}
                <input
                  className={`${field} mt-1`}
                  maxLength={500}
                  value={draft.eventDescription}
                  onChange={e => set('eventDescription', e.target.value)}
                />
              </label>
            </div>
          )}

          {/* 10. NOTIFY: PUSH_ALERT */}
          {draft.action === 'PUSH_ALERT' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Mã loại cảnh báo (alertType)' : 'Alert type'}
                  <input
                    className={`${field} mt-1 font-mono`}
                    value={draft.alertType}
                    onChange={e => set('alertType', e.target.value.toUpperCase())}
                    placeholder="SECURITY_INTRUSION"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {vi ? 'Mức độ (severity)' : 'Severity'}
                  <select
                    className={`${field} mt-1`}
                    value={draft.severity}
                    onChange={e => set('severity', e.target.value as StepEditorDraft['severity'])}
                  >
                    {(['INFO', 'LOW', 'MEDIUM', 'HIGH', 'WARNING', 'CRITICAL'] as const).map(sev => (
                      <option key={sev} value={sev}>{sev}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block text-xs font-semibold text-slate-700">
                {vi ? 'Tiêu đề cảnh báo (tùy chọn)' : 'Alert title (optional)'}
                <input
                  className={`${field} mt-1`}
                  maxLength={200}
                  value={draft.alertTitle}
                  onChange={e => set('alertTitle', e.target.value)}
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                {vi ? 'Nội dung cảnh báo gửi thành viên nhà (bắt buộc)' : 'Alert message'}
                <input
                  className={`${field} mt-1`}
                  maxLength={500}
                  value={draft.alertMessage}
                  onChange={e => set('alertMessage', e.target.value)}
                />
              </label>
            </div>
          )}

          <label className="block text-xs font-semibold text-slate-700">
            {vi ? 'Ghi chú (không bắt buộc)' : 'Description (optional)'}
            <input
              className={`${field} mt-1.5`}
              maxLength={2000}
              value={draft.description}
              onChange={event => set('description', event.target.value)}
            />
          </label>

          {(!isExecutable || (draft.action === 'PLAY_AUDIO' && draft.audioMode === 'SIREN')) && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-4 text-amber-900">
              {vi
                ? 'BE có thể lưu bản nháp với thao tác này, nhưng bộ thực thi Mission v2 hiện chưa hỗ trợ chạy action/mode này.'
                : 'The backend can save this in a draft, but the Mission v2 executor does not execute this action/mode yet.'}
            </p>
          )}
        </div>

        <footer className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button type="button" className={secondary} disabled={saving} onClick={onClose}>
            {vi ? 'Hủy' : 'Cancel'}
          </button>
          <button
            type="button"
            className={primary}
            disabled={isSaveDisabled}
            onClick={onSave}
          >
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {vi ? 'Lưu bước' : 'Save step'}
          </button>
        </footer>
      </section>
    </div>
  );
}

function ParameterFields({
  definitions,
  values,
  endpoints,
  zones,
  vi,
  onChange
}: {
  definitions: Record<string, string>;
  values: Record<string, unknown>;
  endpoints: EndpointView[];
  zones: ZoneView[];
  vi: boolean;
  onChange: (key: string, value: unknown) => void;
}) {
  const keys = [...new Set([...Object.keys(definitions), ...Object.keys(values)])];
  if (!keys.length) {
    return (
      <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
        {vi ? 'Phiên bản này không yêu cầu tham số bổ sung.' : 'This version has no additional parameters.'}
      </p>
    );
  }
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      {keys.map(key => {
        const type = definitions[key] || 'STRING';
        const label = key.replace(/_/g, ' ');
        const value = values[key] ?? '';
        const select = (options: Array<{ value: string; label: string }>) => (
          <select className={field} value={String(value)} onChange={event => onChange(key, event.target.value)}>
            <option value="">{vi ? 'Chọn giá trị' : 'Choose a value'}</option>
            {options.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        );
        return (
          <label key={key} className="text-xs font-semibold text-slate-700">
            {label} <span className="font-normal text-slate-400">· {type}</span>
            {type === 'ENDPOINT_KEY' ? (
              select(endpoints.map(endpoint => ({ value: endpoint.endpointKey, label: `${endpoint.name} · ${endpoint.endpointKey}` })))
            ) : type === 'ZONE_KEY' ? (
              select(zones.map(zone => ({ value: zone.zoneKey, label: `${zone.name} · ${zone.zoneKey}` })))
            ) : type === 'BOOLEAN' ? (
              <select className={`${field} mt-1`} value={String(value)} onChange={event => onChange(key, event.target.value === 'true')}>
                <option value="true">{vi ? 'Có' : 'Yes'}</option>
                <option value="false">{vi ? 'Không' : 'No'}</option>
              </select>
            ) : (
              <input
                className={`${field} mt-1`}
                type={type === 'INTEGER' || type === 'NUMBER' ? 'number' : 'text'}
                step={type === 'INTEGER' ? '1' : 'any'}
                value={String(value)}
                onChange={event =>
                  onChange(
                    key,
                    type === 'INTEGER'
                      ? event.target.value === ''
                        ? ''
                        : Number.parseInt(event.target.value, 10)
                      : type === 'NUMBER'
                        ? event.target.value === ''
                          ? ''
                          : Number(event.target.value)
                        : event.target.value
                  )
                }
              />
            )}
          </label>
        );
      })}
    </div>
  );
}

function PageHeading({
  lang,
  title,
  subtitle,
  onRefresh,
  loading,
  badge,
  action
}: {
  lang: Language;
  title: string;
  subtitle: string;
  onRefresh: () => void;
  loading: boolean;
  badge?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="text-[11px] font-bold uppercase tracking-[.16em] text-sky-700">
            {viOf(lang) ? 'Điều phối nhiệm vụ' : 'MISSION COORDINATION'}
          </p>
          {badge}
        </div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-1 text-xs leading-5 text-slate-500">{subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className={secondary} onClick={onRefresh} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {viOf(lang) ? 'Làm mới' : 'Refresh'}
        </button>
        {action}
      </div>
    </header>
  );
}

function EmptyNotice({ lang }: { lang: Language }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
      {viOf(lang) ? 'Hãy chọn ngôi nhà trước để xem và quản lý dữ liệu điều phối.' : 'Select a home first to view and manage coordination data.'}
    </div>
  );
}

function Loading({ lang }: { lang: Language }) {
  return (
    <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
      <LoaderCircle className="h-4 w-4 animate-spin" />
      {viOf(lang) ? 'Đang tải…' : 'Loading…'}
    </div>
  );
}

function Pill({ active, label }: { active: boolean; label: string }) {
  return (
    <span className={`rounded-md px-2 py-1 text-[10px] font-semibold ${active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
      {active ? <Check className="mr-1 inline h-3 w-3" /> : null}
      {label}
    </span>
  );
}
