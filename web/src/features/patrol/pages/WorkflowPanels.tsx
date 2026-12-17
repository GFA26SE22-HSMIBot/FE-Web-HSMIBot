import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {

  Activity, AlertCircle, Archive, ArrowDown, ArrowUp, Bell, Bot, Camera, Check, CheckCircle2,

  ChevronDown, ChevronRight, Clock, Compass, Copy, Eye, FileText, GitBranch, Layers,

  LoaderCircle, MapPin, Navigation, PauseCircle, Pencil, Play, Plus, Radio, RefreshCw,

  Save, Search, ShieldAlert, ShieldCheck, Sparkles, Thermometer, Trash2, Volume2, X

} from 'lucide-react';

import { Language } from '../../../types';
import { describeError } from '../../../services/apiErrors';

import { useAppDialog } from '../../../components/ui/AppDialogProvider';
import { WorkflowDetailSkeleton, WorkflowListSkeleton } from '../../../components/ui/SkeletonShimmer';

import {

  workflowApi, StepTypeAction, StepTypeCatalogItem, WorkflowDefinition,

  WorkflowStep, WorkflowStepWrite, WorkflowTask,

  WorkflowTaskWrite, WorkflowWrite,

  setCachedActiveWorkflows, setCachedWorkflowDetail

} from '../../../services/workflowApi';

import { EndpointView, ZoneView, mappingApi } from '../../../services/mappingApi';

import { detectionMode, DOCK_ENDPOINT_TYPES, EDITABLE_ACTIONS, maxTimeoutSeconds, MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS, MOVE_TO_POINT_MAX_TIMEOUT_SECONDS, PATROL_ZONE_MAX_TIMEOUT_SECONDS, validateStepWrite, visionConfig, WAIT_MAX_SECONDS, WAIT_MIN_SECONDS, waitDisplay, waitSeconds, type WaitUnit } from '../workflowContract';

import { personEvidenceSample } from '../workflowSamples';
import { navigableMoveEndpoints } from '../zoneEndpointCandidates';

import { ZoneEndpointOrderPanel } from '../ZoneEndpointOrderPanel';

import { WorkflowEditorPage } from './WorkflowEditorPage';
import { useHouseMaps } from '../../mapping/hooks/useHouseMaps';
import { workflowMapBlock, workflowMapId, workflowMapName } from '../../mapping/multiMap';

type Props = { lang: Language; houseId?: number; isOwner?: boolean; subNav?: React.ReactNode };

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

  returnToStart: boolean;

  maxSpeed: number;

  timeoutSeconds: number;

  retryCount: number;

  retryDelaySeconds: number;

  // CONDITION / WAIT

  waitDurationSeconds: number;

  waitUnit: WaitUnit;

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

  evidenceEnabled: boolean;

  evidenceDurationSeconds: number;

  evidenceMaxImages: number;

  originalStaticConfig: Record<string, unknown>;

  // EXECUTE_ACTION / PLAY_AUDIO

  audioMode: 'TTS';

  audioContent: string;

  // EXECUTE_ACTION / CAPTURE_MEDIA

  captureMode: 'SNAPSHOT' | 'VIDEO' | 'STREAM';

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

  returnToStart: false,

  maxSpeed: 0.2,

  timeoutSeconds: MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS,

  retryCount: 0,

  retryDelaySeconds: 0,

  waitDurationSeconds: 1,

  waitUnit: 'SECONDS',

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

  evidenceEnabled: false,

  evidenceDurationSeconds: 4,

  evidenceMaxImages: 3,

  originalStaticConfig: {},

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

function formatCleanName(name: string): string {

  if (!name) return '';

  // Strip trailing technical IDs like #7745, #4465, #3153, #6069

  return name.replace(/\s*#[0-9a-fA-F]+\s*$/, '').trim();

}

const actionNames: Record<string, string> = {

  MOVE_TO_POINT: 'Đi đến điểm',

  PATROL_ZONE: 'Tuần tra khu vực',

  DOCK: 'Đi về vị trí đỗ',

  READ_ENVIRONMENT: 'Đọc cảm biến môi trường',

  ANALYZE_VISION: 'Nhận diện qua camera',

  CHECK_IF: 'Kiểm tra điều kiện',

  WAIT: 'Chờ theo thời gian',

  CAPTURE_MEDIA: 'Chụp ảnh',

  PLAY_AUDIO: 'Phát giọng nói qua loa',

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

    chips.push({ label: `📍 ${target || (vi ? 'Chưa chọn khu vực' : 'No zone selected')}`, highlight: true });

    if (maxSpeed != null) chips.push({ label: `${vi ? 'Tối đa' : 'Max'} ${String(maxSpeed)} m/s` });

    return chips;

  }

  if (step.action === 'MOVE_TO_POINT' || step.action === 'DOCK') {

    chips.push({ label: `📍 ${target || (vi ? 'Chưa chọn điểm' : 'No destination')}`, highlight: true });

    if (maxSpeed != null) chips.push({ label: `${vi ? 'Tối đa' : 'Max'} ${String(maxSpeed)} m/s` });

    return chips;

  }

  if (step.action === 'READ_ENVIRONMENT') {

    const sensorMap: Record<string, string> = {

      SMOKE: vi ? 'Khói' : 'Smoke',

      TEMPERATURE: vi ? 'Nhiệt độ' : 'Temperature',

      HUMIDITY: vi ? 'Độ ẩm' : 'Humidity',

      AIR_QUALITY: vi ? 'Không khí' : 'Air quality'

    };

    const sensors = Array.isArray(c.sensors)

      ? c.sensors.map((s: string) => sensorMap[s] || s).join(', ')

      : '—';

    chips.push({ label: `${vi ? 'Cảm biến' : 'Sensors'}: ${sensors}`, highlight: true });

    chips.push({ label: `${vi ? 'Thời lượng' : 'Duration'}: ${String(c.durationSeconds ?? c.duration_seconds ?? 5)}s` });

    return chips;

  }

  if (step.action === 'CHECK_IF') {

    const operandLabels: Record<string, { vi: string; en: string }> = {
      detected: { vi: 'Phát hiện', en: 'Detected' },
      recognition_status: { vi: 'Nhận diện', en: 'Recognition' },
      person_detected: { vi: 'Phát hiện người', en: 'Person detected' },
      unknown_person: { vi: 'Người lạ', en: 'Stranger' },
      temperature: { vi: 'Nhiệt độ', en: 'Temperature' },
      humidity: { vi: 'Độ ẩm', en: 'Humidity' },
      smoke: { vi: 'Khói', en: 'Smoke' },
      air_quality: { vi: 'Không khí', en: 'Air quality' },
    };

    const opLabels: Record<string, { vi: string; en: string }> = {
      EQ: { vi: 'bằng', en: 'is' },
      NEQ: { vi: 'khác', en: 'is not' },
      GT: { vi: 'lớn hơn', en: '>' },
      GTE: { vi: 'từ', en: '>=' },
      LT: { vi: 'nhỏ hơn', en: '<' },
      LTE: { vi: 'tối đa', en: '<=' },
    };

    const valLabels: Record<string, { vi: string; en: string }> = {
      true: { vi: 'Có', en: 'Yes' },
      false: { vi: 'Không', en: 'No' },
      KNOWN: { vi: 'Thành viên', en: 'Household member' },
      UNKNOWN: { vi: 'Người lạ', en: 'Stranger' },
      UNVERIFIED: { vi: 'Chưa xác minh', en: 'Unverified' },
    };

    const rawLeft = String(c.leftOperand || c.left_operand || '—');
    const rawOp = String(c.operator || '');
    const rawRight = String(c.rightOperand ?? c.right_operand ?? '');
    const leftText = operandLabels[rawLeft]?.[vi ? 'vi' : 'en'] || rawLeft;
    const opText = opLabels[rawOp.toUpperCase()]?.[vi ? 'vi' : 'en'] || rawOp;
    const rightText = valLabels[rawRight]?.[vi ? 'vi' : 'en'] || valLabels[rawRight.toUpperCase()]?.[vi ? 'vi' : 'en'] || rawRight;

    chips.push({

      label: `${vi ? 'Nếu' : 'If'}: ${leftText} ${opText} ${rightText}`,

      highlight: true

    });

    return chips;

  }

  if (step.action === 'ANALYZE_VISION') {

    const modeMap: Record<string, string> = {

      PERSON_DETECTION: vi ? 'Phát hiện người' : 'Person Detection',

      FACE_DETECTION: vi ? 'Phát hiện khuôn mặt' : 'Face Detection',

      FACE_RECOGNITION: vi ? 'Nhận diện khuôn mặt' : 'Face Recognition',

      MOTION: vi ? 'Phát hiện chuyển động' : 'Motion Detection'

    };

    const modeStr = String(c.mode || '—');

    chips.push({ label: `${vi ? 'Chế độ camera' : 'Vision mode'}: ${modeMap[modeStr] || modeStr}`, highlight: true });

    return chips;

  }

  if (step.action === 'CAPTURE_MEDIA') {

    chips.push({ label: vi ? 'Ảnh chụp bằng chứng' : 'Evidence photo', highlight: true });

    return chips;

  }

  if (step.action === 'PLAY_AUDIO') {

    const audioMap: Record<string, string> = {

      TTS: vi ? 'Giọng nói phát ra loa' : 'Voice announcement',

      BEEP: vi ? 'Âm thanh cảnh báo' : 'Alert sound'

    };

    const audioStr = String(c.mode || '—');

    chips.push({ label: `${vi ? 'Âm thanh' : 'Audio'}: ${audioMap[audioStr] || audioStr}`, highlight: true });

    return chips;

  }

  if (step.action === 'PUSH_ALERT') {

    const sevMap: Record<string, { vi: string; en: string }> = {
      INFO: { vi: 'Thông tin', en: 'Info' },
      LOW: { vi: 'Mức thấp', en: 'Low' },
      MEDIUM: { vi: 'Trung bình', en: 'Medium' },
      HIGH: { vi: 'Mức cao', en: 'High' },
      WARNING: { vi: 'Cảnh báo', en: 'Warning' },
      CRITICAL: { vi: 'Nghiêm trọng', en: 'Critical' },
    };
    const rawSev = String(c.severity || 'INFO');
    chips.push({ label: sevMap[rawSev.toUpperCase()]?.[vi ? 'vi' : 'en'] || rawSev, highlight: true });

    chips.push({ label: String(c.message || c.alertType || c.alert_type || (vi ? 'Chưa có nội dung' : 'No message')) });

    return chips;

  }

  if (step.action === 'LOG_EVENT') {

    const eventMap: Record<string, string> = {

      PATROL_CHECKPOINT_PASSED: vi ? 'Qua điểm kiểm tra' : 'Checkpoint Passed',

      PATROL_CHECKPOINT_DONE: vi ? 'Hoàn thành điểm kiểm tra' : 'Checkpoint Done',

      PATROL_CHECKPOINT: vi ? 'Điểm kiểm tra' : 'Checkpoint',

      PATROL_COMPLETED: vi ? 'Hoàn thành tuần tra' : 'Patrol Completed',

      OBSTACLE_DETECTED: vi ? 'Phát hiện vật cản' : 'Obstacle Detected',

      ANOMALY_DETECTED: vi ? 'Phát hiện bất thường' : 'Anomaly Detected',

      FIRE_SUSPECTED: vi ? 'Nghi vấn cháy nổ' : 'Fire Suspected'

    };

    const evStr = String(c.eventType || c.event_type || '—');

    chips.push({ label: `${vi ? 'Sự kiện' : 'Event'}: ${eventMap[evStr] || evStr}`, highlight: true });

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

interface WorkflowPanelMemoryCache {
  items: WorkflowDefinition[];
  selectedId: number | null;
  detailMap: Map<number, WorkflowDefinition>;
  fetchedAt?: number;
}
const workflowPanelMemoryCache = new Map<number, WorkflowPanelMemoryCache>();
const workflowPrefetchInFlight = new Map<number, Promise<void>>();

if (typeof window !== 'undefined') {
  window.addEventListener('hsmibot:session-expired', () => {
    workflowPanelMemoryCache.clear();
    workflowPrefetchInFlight.clear();
  });
}

export async function prefetchWorkflowDefinitions(houseId: number): Promise<void> {
  if (!houseId) return;
  const existing = workflowPanelMemoryCache.get(houseId);
  if (existing?.fetchedAt && Date.now() - existing.fetchedAt < 45_000) return;

  const inflight = workflowPrefetchInFlight.get(houseId);
  if (inflight) return inflight;

  const task = Promise.all([
    workflowApi.list(houseId, 0, 100),
    workflowApi.stepTypes().catch(() => undefined),
    workflowApi.capabilities().catch(() => undefined),
  ])
    .then(async ([page]) => {
      const rows = pageItems(page);
      setCachedActiveWorkflows(houseId, rows.filter(w => w.status === 'ACTIVE'));
      const prev = workflowPanelMemoryCache.get(houseId);
      const detailMap = new Map<number, WorkflowDefinition>(prev?.detailMap ?? []);
      const firstId = rows[0]?.workflowId ?? null;
      if (firstId && !detailMap.has(firstId)) {
        const detail = await workflowApi.get(houseId, firstId).catch(() => rows[0]);
        detailMap.set(firstId, detail);
        if (detail?.tasks) setCachedWorkflowDetail(houseId, detail);
      }
      workflowPanelMemoryCache.set(houseId, {
        items: rows,
        selectedId: prev?.selectedId ?? firstId,
        detailMap,
        fetchedAt: Date.now(),
      });
    })
    .catch(() => undefined)
    .finally(() => {
      if (workflowPrefetchInFlight.get(houseId) === task) {
        workflowPrefetchInFlight.delete(houseId);
      }
    });

  workflowPrefetchInFlight.set(houseId, task);
  return task;
}

export const WorkflowDefinitionsPanel: React.FC<Props> = ({ lang, houseId, isOwner, subNav }) => {
  const vi = viOf(lang);
  const { toasts, dismiss, setNotice, act } = useNotice();
  const { confirm, prompt } = useAppDialog();

  const cachedPanel = houseId ? workflowPanelMemoryCache.get(houseId) : undefined;

  const [items, setItems] = useState<WorkflowDefinition[]>(() => cachedPanel?.items || []);
  const [selected, setSelected] = useState<WorkflowDefinition | null>(() => {
    if (!cachedPanel) return null;
    if (cachedPanel.selectedId && cachedPanel.detailMap.has(cachedPanel.selectedId)) {
      return cachedPanel.detailMap.get(cachedPanel.selectedId)!;
    }
    return cachedPanel.items[0] || null;
  });
  const [loading, setLoading] = useState(() => !cachedPanel);
  const [detailLoading, setDetailLoading] = useState(false);

  const [form, setForm] = useState<WorkflowWrite>(emptyWorkflow);

  const [editingWorkflowTarget, setEditingWorkflowTarget] = useState<'new' | 'edit' | null>(null);

  const [pageView, setPageView] = useState<'list' | 'create' | 'edit'>('list');

  const [editingWorkflow, setEditingWorkflow] = useState<WorkflowDefinition | null>(null);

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

  const [mapId, setMapId] = useState<number | null>(null);

  const [endpoints, setEndpoints] = useState<EndpointView[]>([]);

  const [zones, setZones] = useState<ZoneView[]>([]);

  const [resourceNotice, setResourceNotice] = useState('');

  const [stepDraft, setStepDraft] = useState<StepEditorDraft | null>(null);

  const [savingStep, setSavingStep] = useState(false);

  const [stepTypes, setStepTypes] = useState<StepTypeCatalogItem[]>([]);

  const [navigateStepType, setNavigateStepType] = useState<StepTypeCatalogItem | null>(null);

  const [stepCatalogLoading, setStepCatalogLoading] = useState(true);

  const [stepCatalogError, setStepCatalogError] = useState('');

  useEffect(() => {
    if (!houseId || !workflowPanelMemoryCache.has(houseId)) {
      setItems([]); setSelected(null); setStepDraft(null); setMapId(null);
      setEndpoints([]); setZones([]); setResourceNotice('');
      selectedIdRef.current = null; selectionVersionRef.current += 1;
    }
  }, [houseId]);

  const selectWorkflow = useCallback(async (workflow: WorkflowDefinition) => {
    const selectionVersion = ++selectionVersionRef.current;
    selectedIdRef.current = workflow.workflowId;
    const cachedDetail = houseId ? workflowPanelMemoryCache.get(houseId)?.detailMap.get(workflow.workflowId) : undefined;
    setSelected(cachedDetail || workflow);
    setValidation(null);
    if (!houseId) return;
    if (!cachedDetail) setDetailLoading(true);
    try {
      const detail = await workflowApi.get(houseId, workflow.workflowId);
      if (selectionVersionRef.current === selectionVersion && selectedIdRef.current === workflow.workflowId) {
        setSelected(detail);
        const panelData = workflowPanelMemoryCache.get(houseId);
        if (panelData) {
          panelData.selectedId = workflow.workflowId;
          panelData.detailMap.set(workflow.workflowId, detail);
        }
      }
    } catch (e) {
      if (selectionVersionRef.current === selectionVersion) {
        setNotice({ ok: false, text: e instanceof Error ? e.message : (vi ? 'Không thể tải chi tiết quy trình.' : 'Could not load workflow details.') });
      }
    } finally {
      if (selectionVersionRef.current === selectionVersion) setDetailLoading(false);
    }
  }, [houseId, setNotice]);

  const startNewWorkflow = () => {

    setEditingWorkflow(null);

    setPageView('create');

  };

  const openEditWorkflowModal = async () => {
    if (!selected) return;
    if (!selected.tasks && houseId) {
      try {
        const full = await workflowApi.get(houseId, selected.workflowId);
        setEditingWorkflow(full);
        setPageView('edit');
      } catch (error) {
        setNotice({ ok: false, text: error instanceof Error ? error.message : (vi ? 'Không thể tải chi tiết quy trình để chỉnh sửa.' : 'Could not load workflow details to edit.') });
      }
      return;
    }
    setEditingWorkflow(selected);
    setPageView('edit');
  };

  const editViaNewDraft = async () => {
    if (!selected || !houseId) return;
    if (!await confirm({
      title: vi ? 'Chỉnh sửa quy trình qua bản nháp mới?' : 'Edit via new draft version?',
      description: vi
        ? `Quy trình “${selected.name}” hiện chưa thể sửa trực tiếp vì đang ${selected.status === 'ACTIVE' ? 'hoạt động' : 'tạm ngừng'}. Hệ thống sẽ tạo một bản nháp mới từ phiên bản này để bạn chỉnh sửa an toàn; khi bạn chọn kích hoạt sau khi lưu, phiên bản cũ sẽ tự chuyển sang tạm ngừng.`
        : `“${selected.name}” is currently ${selected.status === 'ACTIVE' ? 'active' : 'inactive'} and cannot be edited in place. A new editable draft will be created from it; activating on save will replace the previous active version.`,
      confirmLabel: vi ? 'Tạo bản nháp & Chỉnh sửa' : 'Create draft & Edit',
      cancelLabel: vi ? 'Hủy' : 'Cancel',
      tone: 'info',
    })) return;

    try {
      const created = await workflowApi.version(houseId, selected.workflowId);
      const editableDraft = created?.tasks ? created : await workflowApi.get(houseId, created.workflowId);
      workflowPanelMemoryCache.delete(houseId);
      void refresh(editableDraft.workflowId);
      setEditingWorkflow(editableDraft);
      setPageView('edit');
    } catch (error) {
      setNotice({ ok: false, text: error instanceof Error ? error.message : (vi ? 'Không thể tạo bản nháp mới để chỉnh sửa.' : 'Could not create a new draft to edit.') });
    }
  };

  const refresh = useCallback(async (prefer?: number) => {
    if (!houseId) return;
    const requestVersion = ++refreshVersionRef.current;
    const selectionVersion = selectionVersionRef.current;
    if (!workflowPanelMemoryCache.has(houseId)) {
      setLoading(true);
    }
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
      const cachedDetail = workflowPanelMemoryCache.get(houseId)?.detailMap.get(match.workflowId);
      if (cachedDetail) {
        setSelected(cachedDetail);
      } else {
        setDetailLoading(true);
      }
      const detail = await workflowApi.get(houseId, match.workflowId);
      if (
        refreshVersionRef.current === requestVersion &&
        selectionVersionRef.current === selectionVersion &&
        selectedIdRef.current === match.workflowId
      ) {
        setSelected(detail);
        let panelData = workflowPanelMemoryCache.get(houseId);
        if (!panelData) {
          panelData = { items: rows, selectedId: match.workflowId, detailMap: new Map(), fetchedAt: Date.now() };
          workflowPanelMemoryCache.set(houseId, panelData);
        }
        panelData.items = rows;
        panelData.selectedId = match.workflowId;
        panelData.fetchedAt = Date.now();
        panelData.detailMap.set(match.workflowId, detail);
      }
    } catch (e) {
      if (refreshVersionRef.current === requestVersion) {
        setNotice({ ok: false, text: e instanceof Error ? e.message : (vi ? 'Không thể tải danh sách quy trình.' : 'Could not load workflows.') });
      }
    } finally {
      if (refreshVersionRef.current === requestVersion) { setLoading(false); setDetailLoading(false); }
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

      setStepTypes(catalog);

      const navigation = catalog.find(item => item.stepType === 'NAVIGATE');

      if (!navigation) throw new Error(vi ? 'Hệ thống chưa hỗ trợ loại bước di chuyển.' : 'The backend does not provide the NAVIGATE step type.');

      setNavigateStepType(navigation);

    } catch (error) {

      setStepCatalogError(error instanceof Error ? error.message : (vi ? 'Không tải được danh sách các loại bước.' : 'Could not load step types from the backend.'));

    } finally {

      setStepCatalogLoading(false);

    }

  }, [vi]);

  useEffect(() => { void loadStepCatalog(); }, [loadStepCatalog]);

  // Endpoints/Zones always come from the workflow's own map (new workflows: the Active Map).
  const houseMaps = useHouseMaps(houseId ?? null, !!houseId);
  const resourceMapId = pageView === 'create'
    ? houseMaps.activeMapId
    : workflowMapId(pageView === 'edit' ? editingWorkflow : selected, houseMaps.activeMapId);
  const selectedMapName = workflowMapName(selected, houseMaps.maps);
  const selectedMapBlock = workflowMapBlock(selected, houseMaps.activeMap, houseMaps.loaded && !houseMaps.error);

  useEffect(() => {

    if (!houseId) {

      setEndpoints([]);

      setZones([]);

      return;

    }

    let current = true;

    setEndpoints([]);
    setZones([]);
    setMapId(null);

    // Older Backend without the map list: legacy discovery (returns the Active Map).
    const mapRequest = resourceMapId != null
      ? Promise.resolve(resourceMapId)
      : houseMaps.loaded && houseMaps.error ? mappingApi.getMap(houseId).then(map => map.mapId) : null;

    if (!mapRequest) {
      if (houseMaps.loaded) setResourceNotice(vi ? 'Nhà chưa có bản đồ chính: kích hoạt một bản đồ trong Quản lý bản đồ trước khi chọn điểm đến.' : 'No Active Map: activate a map in Map Management first.');
      return () => { current = false; };
    }

    mapRequest.then(async targetMapId => {

      const [nextEndpoints, nextZones] = await Promise.all([

        mappingApi.listEndpoints(targetMapId),

        mappingApi.listZones(targetMapId)

      ]);

      if (!current) return;

      setMapId(targetMapId);

      setEndpoints(nextEndpoints.filter(item => item.endpointKey));

      setZones(nextZones.filter(item => item.zoneKey));

      setResourceNotice('');

    }).catch(error => {

      if (current) {

        setResourceNotice(error instanceof Error ? error.message : (vi ? 'Không tải được điểm đến trên bản đồ.' : 'Could not load map destinations.'));

      }

    });

    return () => { current = false; };

  }, [houseId, vi, resourceMapId, houseMaps.loaded, houseMaps.error]);

  const editable = isOwner && selected?.status === 'DRAFT';

  const navigateCapability = capabilities?.navigate as { actions?: string[]; maxSpeedMps?: number } | undefined;

  const navigationActions = (navigateStepType?.actions || []).filter(action => action.action in actionNames);

  const actionCatalog = Array.isArray(capabilities?.actions) ? capabilities.actions as Array<{ type?: string; action?: string; executable?: boolean }> : [];

  const executableNavigation = actionCatalog.filter(item => item.type === 'NAVIGATE' && item.executable).map(item => item.action);

  const maxSpeedLimit = Math.min(navigateCapability?.maxSpeedMps || 0.2, 0.2);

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

      const existingSample = items.find(item => item.name.startsWith('Flow 1 v2 —') || item.name.startsWith('Tuần tra và ghi nhận người'));

      if (existingSample) {

        selectedIdRef.current = existingSample.workflowId;

        setNotice({

          ok: true,

          text: vi

            ? 'Quy trình mẫu tuần tra người lạ đã có sẵn trong nhà này; đã mở lại bản hiện có.'

            : 'The Flow 1 draft already exists for this house; reopened it.'

        });

        await refresh(existingSample.workflowId);

        return;

      }

      let sampleEndpointKey = endpoints[0]?.endpointKey || '';

      if (!sampleEndpointKey) {

        const map = await mappingApi.getMap(houseId);

        sampleEndpointKey = (await mappingApi.listEndpoints(map.mapId)).find(e => e.endpointKey)?.endpointKey || '';

      }

      const sample = personEvidenceSample(sampleEndpointKey, vi);

      const workflow = await workflowApi.create(houseId, sample.definition);

      workflowId = workflow.workflowId;

      const sampleTasks = sample.tasks;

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

          ? `Đã tạo quy trình mẫu với ${sampleTasks.length} công việc và ${sampleTasks.reduce((acc, t) => acc + t.steps.length, 0)} bước.`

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

            ? 'Bản đồ nhà chưa có điểm đến nào. Hãy tạo ít nhất 1 điểm đến ở mục Quản lý bản đồ trước khi tạo quy trình mẫu.'

            : 'This house map has no endpoints yet. Add at least one endpoint on the map first.'

        });

        return;

      }

      const workflow = await workflowApi.create(houseId, {

        name: vi ? `Tuần tra đa bước (${targetEndpointKey})` : `Multi-Step Patrol (${targetEndpointKey})`,

        description: vi

          ? `Quy trình tuần tra nhiều bước cho Robot: Di chuyển tới ${targetEndpointKey} -> Chờ ổn định -> Đọc cảm biến môi trường -> Quan sát người qua camera -> Chụp ảnh -> Phát giọng nói qua loa -> Kiểm tra điều kiện -> Ghi nhận sự kiện.`

          : `Multi-step patrol workflow: Move to ${targetEndpointKey} -> Wait -> Read sensors -> Camera check -> Take photo -> Play voice message -> Check condition -> Record event.`,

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

              staticConfig: { schemaVersion: 1, endpointKey: targetEndpointKey, maxSpeed: 0.2 },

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

          name: vi ? '3. Chụp ảnh, Phát loa & Ghi nhật ký' : '3. Capture media, TTS & Log event',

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

              name: vi ? 'Phát thông báo qua loa' : 'Announce via TTS',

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

                description: vi ? `Đã kiểm tra cảm biến, nhận diện, chụp ảnh và phát loa tại ${targetEndpointKey}.` : `Completed sensor, AI, snapshot, and TTS check at ${targetEndpointKey}.`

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

          ? 'Đã tạo quy trình tuần tra mẫu (8 bước) sẵn sàng kích hoạt và chạy!'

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

        text: e instanceof Error ? e.message : (vi ? 'Không thể tạo quy trình tuần tra mẫu.' : 'Could not create runnable v2 sample.')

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

      returnToStart: config.returnToStart === true,

      maxSpeed: Number(config.maxSpeed ?? config.max_speed ?? 0.2),

      timeoutSeconds: step.timeoutSeconds ?? (step.action === 'ANALYZE_VISION' ? 15 : step.action === 'MOVE_TO_POINT' ? MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS : 60),

      retryCount: step.retryCount ?? 0,

      retryDelaySeconds: step.retryDelaySeconds ?? 0,

      waitDurationSeconds: waitDisplay(Number(config.durationSeconds ?? config.duration_seconds ?? 1)).value,

      waitUnit: waitDisplay(Number(config.durationSeconds ?? config.duration_seconds ?? 1)).unit,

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

      originalStaticConfig: config,

      evidenceEnabled: config.onDetect != null,

      evidenceDurationSeconds: Number((config.onDetect as Record<string, unknown> | undefined)?.durationSeconds ?? 4),

      evidenceMaxImages: Number((config.onDetect as Record<string, unknown> | undefined)?.maxImages ?? 3),

      audioMode: 'TTS',

      audioContent: String(config.content ?? 'Robot đã đến điểm kiểm tra.'),

      captureMode: (config.mode === 'VIDEO' ? 'VIDEO' : (config.mode === 'STREAM' ? 'STREAM' : 'SNAPSHOT')),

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

    let retryCount = 0;

    let retryDelaySeconds = 0;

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

        timeoutSeconds = Math.min(timeoutSeconds, MOVE_TO_POINT_MAX_TIMEOUT_SECONDS);

        staticConfig = { schemaVersion: 1, endpointKey: draft.endpointKey, maxSpeed: draft.maxSpeed };

      } else if (draft.action === 'DOCK') {

        timeoutSeconds = Math.min(timeoutSeconds, MOVE_TO_POINT_MAX_TIMEOUT_SECONDS);

        staticConfig = { schemaVersion: 1, dockEndpointKey: draft.endpointKey, maxSpeed: draft.maxSpeed };

      } else {

        timeoutSeconds = Math.min(timeoutSeconds, PATROL_ZONE_MAX_TIMEOUT_SECONDS);

        staticConfig = { schemaVersion: 1, zoneKey: draft.zoneKey, maxSpeed: draft.maxSpeed, sensors: draft.sensors, returnToStart: draft.returnToStart };

      }

    } else if (draft.action === 'WAIT') {

      retryCount = 0;

      retryDelaySeconds = 0;

      const seconds = waitSeconds(Number(draft.waitDurationSeconds), draft.waitUnit);

      if (!Number.isInteger(seconds) || seconds < WAIT_MIN_SECONDS || seconds > WAIT_MAX_SECONDS) {

        setNotice({ ok: false, text: vi ? `Thời gian chờ phải là số giây nguyên từ ${WAIT_MIN_SECONDS} đến ${WAIT_MAX_SECONDS} (tối đa 60 phút).` : `Wait must be a whole number of seconds between ${WAIT_MIN_SECONDS} and ${WAIT_MAX_SECONDS} (60 minutes max).` });

        return;

      }

      staticConfig = { schemaVersion: 1, durationSeconds: seconds };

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

      try { staticConfig = visionConfig(draft); }

      catch (error) { setNotice({ ok: false, text: error instanceof Error ? error.message : (vi ? 'Cấu hình quan sát camera chưa hợp lệ.' : 'Invalid vision config') }); return; }

    } else if (draft.action === 'PLAY_AUDIO') {

      const text = draft.audioContent.trim();

      if (!text || text.length > 200) {

        setNotice({ ok: false, text: vi ? 'Nội dung phát loa phải từ 1–200 ký tự.' : 'TTS content must be 1–200 characters.' });

        return;

      }

      staticConfig = { schemaVersion: 1, mode: 'TTS', content: text };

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

    const action = stepTypes.find(t => t.stepType === draft.stepType)?.actions.find(a => a.action === draft.action);

    const problems = validateStepWrite(body);

    if (!action?.executable) problems.unshift(vi ? 'Hệ thống chưa hỗ trợ thực thi thao tác này.' : 'Backend does not execute this action.');

    if (problems.length) { setNotice({ ok: false, text: problems[0] }); return; }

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

        title: vi ? 'Tạo bản nháp mới?' : 'Create a new draft version?',

        description: vi ? `Bản nháp mới sẽ được sao chép từ “${selected.name}” để bạn chỉnh sửa an toàn. Phiên bản hiện tại vẫn giữ nguyên.` : `A new draft will be copied from “${selected.name}” so you can edit safely. The current version remains unchanged.`,

        confirmLabel: vi ? 'Tạo bản nháp' : 'Create draft',

        cancelLabel: vi ? 'Hủy' : 'Cancel',

        tone: 'info'

      })) return;

      let createdWorkflowId: number | undefined;
      if (await act(async () => {
        const created = await workflowApi.version(houseId, workflowId);
        createdWorkflowId = created?.workflowId;
      }, vi ? 'Đã tạo phiên bản nháp mới.' : 'New draft version created.')) {
        workflowPanelMemoryCache.delete(houseId);
        await refresh(createdWorkflowId);
      }

      return;

    }

    const actionCopy = action === 'activate'

      ? {

          title: vi ? 'Kích hoạt quy trình này?' : 'Activate this workflow?',

          description: vi ? `Khi kích hoạt, “${selected.name}” sẽ sẵn sàng để bạn bấm chạy ngay hoặc đặt lịch tự động cho Robot.` : `Once activated, “${selected.name}” will be ready to run on demand or use in schedules.`,

          confirmLabel: vi ? 'Kích hoạt ngay' : 'Activate now',

          tone: 'success' as const,

          icon: 'activate' as const

        }

      : action === 'deactivate'

        ? {

            title: vi ? 'Tạm ngừng quy trình này?' : 'Pause this workflow?',

            description: vi ? `“${selected.name}” sẽ tạm ngừng và chưa thể chọn cho nhiệm vụ mới cho đến khi bạn bật lại.` : `“${selected.name}” will be paused until you enable it again.`,

            confirmLabel: vi ? 'Tạm ngừng' : 'Pause',

            tone: 'warning' as const,

            icon: 'deactivate' as const

          }

        : {

            title: vi ? 'Lưu trữ quy trình này?' : 'Archive this workflow?',

            description: vi ? `“${selected.name}” sẽ được chuyển vào mục Lưu trữ để danh sách gọn gàng hơn. Lịch sử các lần chạy trước vẫn được giữ nguyên.` : `“${selected.name}” will be moved to Archive to keep your list clean. Past run history remains intact.`,

            confirmLabel: vi ? 'Lưu trữ' : 'Archive',

            tone: 'danger' as const,

            icon: 'archive' as const

          };

    if (!await confirm({ ...actionCopy, cancelLabel: vi ? 'Hủy' : 'Cancel' })) return;

    if (await act(() => workflowApi.lifecycle(houseId, workflowId, action), vi ? 'Đã cập nhật trạng thái quy trình.' : 'Workflow status updated.')) {

      await refresh();

    }

  };

    if (!houseId) return (
      <div className="min-h-full bg-[#f5f8fc] px-4 py-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1440px]">
          {subNav && <div className="mb-5">{subNav}</div>}
          <EmptyNotice lang={lang} />
        </div>
      </div>
    );

  if (pageView === 'create' || pageView === 'edit') {

    return (

      <div className="min-h-full bg-[#f5f8fc] px-4 py-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1440px]">
          {subNav && <div className="mb-5">{subNav}</div>}

        <ToastViewport toasts={toasts} onDismiss={dismiss} vi={vi} />

        <WorkflowEditorPage

          lang={lang}

          houseId={houseId}

          mode={pageView}

          initialWorkflow={editingWorkflow}

          endpoints={endpoints}

          zones={zones}

          mapId={mapId}

          mapName={houseMaps.maps.find(item => item.mapId === mapId)?.mapName ?? null}

          activeMapId={houseMaps.activeMapId}

          maxSpeedLimit={maxSpeedLimit}

          onBack={() => setPageView('list')}

          onSaved={async (saved) => {

            setPageView('list');

            setNotice({

              ok: true,

              text: vi

                ? `Đã lưu thành công quy trình “${saved.name}”.`

                : `Workflow “${saved.name}” saved successfully.`

            });

            selectedIdRef.current = saved.workflowId;

            if (houseId) workflowPanelMemoryCache.delete(houseId);

            await refresh(saved.workflowId);

          }}

        />

        </div>

      </div>

    );

  }

  return (

    <div className="min-h-full bg-[#f5f8fc] px-4 py-5 sm:px-6 lg:px-8">

      <div className="mx-auto max-w-[1440px]">

      <ToastViewport toasts={toasts} onDismiss={dismiss} vi={vi} />

      <PageHeading

        lang={lang}

        title={vi ? 'Quy trình robot' : 'Robot workflows'}

        subtitle={vi ? 'Quản lý và thiết kế các quy trình tuần tra, di chuyển tự động cho robot.' : 'Manage and design autonomous patrol routes for your robot.'}

        subNav={subNav}

        action={

          isOwner ? (

            <button className={primary} onClick={startNewWorkflow}>

              <Plus className="h-4 w-4" />

              {vi ? 'Tạo quy trình mới' : 'New workflow'}

            </button>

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

            {vi ? 'Không thể tải danh sách loại bước từ hệ thống; hãy thử làm mới trước khi thêm bước.' : 'Could not load the backend Step Type catalog. Refresh before adding a step.'}{' '}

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

          mapId={mapId}

          draft={stepDraft}

          endpoints={endpoints}

          zones={zones}

          stepTypes={stepTypes}

          actions={navigationActions}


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

              placeholder={vi ? 'Tìm quy trình...' : 'Search workflows...'}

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

            <WorkflowListSkeleton rows={6} ariaLabel={vi ? 'Đang tải danh sách quy trình…' : 'Loading workflows…'} />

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

                        {formatCleanName(w.name)}

                      </span>

                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">

                      <StatusBadge status={w.status} vi={vi} />

                      <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-400">

                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${wfType.color}`}>

                          {vi ? wfType.vi : wfType.en}

                        </span>

                        <span>v{w.versionNo}</span>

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

          {(loading && !items.length) || detailLoading ? (

            <WorkflowDetailSkeleton ariaLabel={vi ? 'Đang tải chi tiết quy trình…' : 'Loading workflow details…'} />

          ) : selected ? (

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

                            {wfType ? (vi ? wfType.vi : wfType.en) : (selected.workflowType || (vi ? 'Tùy chỉnh' : 'Custom'))}

                          </span>

                        );

                      })()}

                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">

                        {vi ? `Phiên bản v${selected.versionNo}` : `Version v${selected.versionNo}`}

                      </span>

                      {selectedMapName && (
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${selectedMapBlock ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-sky-50 text-sky-700 ring-sky-200'}`}>
                          {vi ? `Bản đồ: ${selectedMapName}` : `Map: ${selectedMapName}`}{selected.mapId === houseMaps.activeMapId ? (vi ? ' (Đang dùng)' : ' (Active)') : ''}
                        </span>
                      )}

                    </div>

                    {selectedMapBlock && (
                      <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] leading-4 text-amber-800">{selectedMapBlock}</p>
                    )}

                    <h2 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900">

                      {formatCleanName(selected.name)}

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

                      <button type="button" className={secondary} onClick={() => void openEditWorkflowModal()}>

                        <Pencil className="h-3.5 w-3.5 text-slate-500" />

                        {vi ? 'Chỉnh sửa quy trình' : 'Edit workflow'}

                      </button>

                    )}

                    {isOwner && (selected.status === 'ACTIVE' || selected.status === 'INACTIVE') && (

                      <>

                        <button type="button" className={secondary} onClick={() => void editViaNewDraft()}>

                          <Pencil className="h-3.5 w-3.5 text-sky-600" />

                          {vi ? 'Chỉnh sửa quy trình' : 'Edit workflow'}

                        </button>

                        <button type="button" className={secondary} onClick={() => void lifecycle('version')}>

                          <Copy className="h-3.5 w-3.5 text-slate-500" />

                          {vi ? 'Tạo bản nháp mới' : 'New draft version'}

                        </button>

                      </>

                    )}

                    {isOwner && (

                      <button type="button" className={secondary} onClick={() => void lifecycle('validate')}>

                        <ShieldCheck className="h-3.5 w-3.5 text-sky-600" />

                        {vi ? 'Kiểm tra hợp lệ' : 'Validate'}

                      </button>

                    )}

                  </div>

                  <div className="flex flex-wrap items-center gap-2">

                    {isOwner && selected.status === 'DRAFT' && (

                      <button

                        type="button"

                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700"

                        onClick={() => void lifecycle('activate')}

                      >

                        <Play className="h-3.5 w-3.5" />

                        {vi ? 'Kích hoạt quy trình' : 'Activate'}

                      </button>

                    )}

                    {isOwner && selected.status === 'ACTIVE' && (

                      <button

                        type="button"

                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"

                        onClick={() => void lifecycle('deactivate')}

                      >

                        <PauseCircle className="h-3.5 w-3.5" />

                        {vi ? 'Ngừng hoạt động' : 'Deactivate'}

                      </button>

                    )}

                    {isOwner && selected.status === 'INACTIVE' && (

                      <button type="button" className={secondary} onClick={() => void lifecycle('archive')}>

                        <Archive className="h-3.5 w-3.5 text-slate-500" />

                        {vi ? 'Lưu trữ' : 'Archive'}

                      </button>

                    )}

                    {isOwner && selected.status === 'DRAFT' && (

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

                                {!vi && <><span className="font-semibold">{x.path}:</span> </>}{vi ? (describeError(x.code, true)?.message || x.message) : x.message}{!vi && <> <span className="opacity-75">({x.code})</span></>}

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

                        ? (vi ? 'Sắp xếp các nhóm công việc và thiết lập từng bước cho Robot.' : 'Organize tasks and configure steps for the robot.')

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

                      {vi ? 'Thêm công việc' : 'Add task'}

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

                                          {step.action === 'MOVE_TO_POINT' ? (

                                            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600" title={vi ? 'Thời gian tối đa để Robot đi tới điểm đích.' : 'Maximum travel time to reach destination.'}>

                                              <Clock className="h-2.5 w-2.5 text-slate-400" />

                                              {vi ? `Thời gian đi tối đa: ${step.timeoutSeconds ?? MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS} giây` : `Max travel time: ${step.timeoutSeconds ?? MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS}s`}

                                            </span>

                                          ) : step.timeoutSeconds ? (

                                            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">

                                              <Clock className="h-2.5 w-2.5 text-slate-400" />

                                              {step.action === 'WAIT'

                                                ? (vi ? 'Thời gian chờ: 1 giây' : 'Wait: 1 second')

                                                : (vi ? `Thời gian tối đa: ${step.timeoutSeconds} giây` : `Max time: ${step.timeoutSeconds}s`)}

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

                        {vi ? 'Quy trình chưa có công việc' : 'No tasks in this workflow'}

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

    </div>

  );

};

// ============================================================================

const runStatusStyle: Record<string, { vi: string; en: string; badge: string; dot: string }> = {

  QUEUED: { vi: 'Đang xếp hàng', en: 'Queued', badge: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200', dot: 'bg-amber-500' },

  RUNNING: { vi: 'Đang thực thi', en: 'Running', badge: 'bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-200', dot: 'bg-sky-500 animate-pulse' },

  SUCCEEDED: { vi: 'Hoàn thành', en: 'Succeeded', badge: 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200', dot: 'bg-emerald-500' },

  COMPLETED: { vi: 'Hoàn thành', en: 'Completed', badge: 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200', dot: 'bg-emerald-500' },

  FAILED: { vi: 'Thất bại', en: 'Failed', badge: 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-200', dot: 'bg-rose-500' },

  CANCELLED: { vi: 'Đã hủy', en: 'Cancelled', badge: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200', dot: 'bg-slate-400' },

};

function RunStatusPill({ status, vi }: { status: string; vi: boolean }) {

  const s = runStatusStyle[status] || {

    vi: status,

    en: status,

    badge: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',

    dot: 'bg-slate-400',

  };

  return (

    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.badge}`}>

      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />

      {vi ? s.vi : s.en}

    </span>

  );

}

// 2. WORKFLOW EVENTS PANEL (SỰ KIỆN QUY TRÌNH REALTIME)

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

          setError(e instanceof Error ? e.message : (vi ? 'Mất kết nối tới máy chủ.' : 'Connection failed'));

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

        title={vi ? 'Sự kiện quy trình trực tiếp' : 'Live workflow events'}

        subtitle={vi ? 'Theo dõi sự kiện và trạng thái nhiệm vụ, cập nhật từ hệ thống mỗi 2 giây.' : 'Monitor Mission events and state changes polled from Backend every 2 seconds.'}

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

              : error || (vi ? 'Đang tải sự kiện…' : 'Loading events…')}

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

            placeholder={vi ? 'Tìm sự kiện...' : 'Search events...'}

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

                      {vi
                        ? ({
                            'workflow-event': 'Sự kiện quy trình',
                            'mission.status.changed': 'Đổi trạng thái nhiệm vụ',
                            'mission.step.updated': 'Cập nhật bước thực hiện',
                            'robot.environment.updated': 'Cập nhật cảm biến môi trường',
                          }[event.event || ''] || event.event || 'Sự kiện quy trình')
                        : (event.event || 'workflow-event')}

                    </span>

                    {parsedObj?.status ? (

                      <RunStatusPill status={String(parsedObj.status)} vi={vi} />

                    ) : null}

                  </div>

                  <time className="font-mono text-[11px] text-slate-400">{event.receivedAt}</time>

                </div>

                {vi ? (
                  <div className="bg-slate-50/70 p-3.5 text-xs text-slate-700">
                    {parsedObj ? (
                      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                        {Object.entries(parsedObj).map(([k, v]) => {
                          const keyLabels: Record<string, string> = {
                            status: 'Trạng thái',
                            workflowId: 'Quy trình',
                            runId: 'Lượt chạy',
                            missionId: 'Nhiệm vụ',
                            stepId: 'Bước',
                            robotId: 'Robot',
                            action: 'Thao tác',
                            message: 'Nội dung',
                            reason: 'Lý do',
                            errorMessage: 'Lỗi',
                          };
                          return (
                            <span key={k}>
                              <span className="text-slate-500">{keyLabels[k] || k}:</span>{' '}
                              <strong className="font-semibold text-slate-800">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</strong>
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <span>{formattedJson}</span>
                    )}
                  </div>
                ) : (
                  <pre className="max-h-60 overflow-auto bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-200">
                    {formattedJson}
                  </pre>
                )}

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

              : (vi ? 'Đang lắng nghe sự kiện trực tiếp từ hệ thống…' : 'Listening for live workflow events…')}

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

              value={form.name}

              disabled={saving}

              onChange={e => onChange({ ...form, name: e.target.value })}

              autoFocus

            />

          </label>

          

          <label className="block text-xs font-semibold text-slate-700">

            {vi ? 'Mô tả chi tiết' : 'Description'}

            <textarea

              rows={3}

              maxLength={2000}

              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"

              value={form.description}

              disabled={saving}

              onChange={e => onChange({ ...form, description: e.target.value })}

            />

          </label>

          <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">

            {vi

              ? 'Đặt tên và mô tả ngắn để bạn dễ nhận biết khi sử dụng.'

              : 'Add a clear name and short note to identify this workflow easily.'}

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

  mapId,

  draft,

  endpoints,

  zones,

  stepTypes,

  actions: fallbackNavigateActions,

  maxSpeedLimit,

  vi,

  saving,

  onChange,

  onClose,

  onSave

}: {

  mapId: number | null;

  draft: StepEditorDraft;

  endpoints: EndpointView[];

  zones: ZoneView[];

  stepTypes: StepTypeCatalogItem[];

  actions: StepTypeAction[];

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

    EXECUTE_ACTION: ['PLAY_AUDIO'],

    NOTIFY: ['LOG_EVENT', 'PUSH_ALERT']

  };

  const executableActionsSet = EDITABLE_ACTIONS;

  const currentTypeItem = stepTypes.find(item => item.stepType === draft.stepType);

  const rawCatalogActions = currentTypeItem?.actions?.length

    ? currentTypeItem.actions

    : (draft.stepType === 'NAVIGATE' ? fallbackNavigateActions : []);

  const catalogActions = rawCatalogActions.filter(a => executableActionsSet.has(a.action) && a.executable);

  const availableActionCodes = (catalogActions.length

    ? catalogActions.map(a => a.action as StepEditorDraft['action'])

    : defaultActionsByStepType[draft.stepType] || ['MOVE_TO_POINT']).filter(a => executableActionsSet.has(a));

  const isZone = draft.action === 'PATROL_ZONE';

  const isNavEndpoint = draft.action === 'MOVE_TO_POINT' || draft.action === 'DOCK';

  const selectedZone = zones.find(zone => zone.zoneKey === draft.zoneKey);

  const selectedAction = catalogActions.find(action => action.action === draft.action);

  const isExecutable = selectedAction?.executable === true;

  const fieldDefinition = (name: string) => selectedAction?.fields?.find(item => item.name === name);

  const speedDefinition = fieldDefinition('maxSpeed');

  const destinationEndpoints = draft.action === 'DOCK'
    ? endpoints.filter(endpoint => DOCK_ENDPOINT_TYPES.has(endpoint.endpointType) && !endpoint.navigationBlocked)
    : navigableMoveEndpoints(endpoints);
  const patrolZones = zones.filter(zone => zone.zoneType === 'SPEED' || zone.zoneType === 'FREE_SPEED');

  const waitTotalSeconds = waitSeconds(Number(draft.waitDurationSeconds), draft.waitUnit);

  const waitValid = Number.isInteger(waitTotalSeconds) && waitTotalSeconds >= WAIT_MIN_SECONDS && waitTotalSeconds <= WAIT_MAX_SECONDS;

  const set = <K extends keyof StepEditorDraft>(key: K, value: StepEditorDraft[K]) => onChange({ ...draft, [key]: value });

  const handleStepTypeChange = (nextStepType: StepEditorDraft['stepType']) => {

    const typeItem = stepTypes.find(item => item.stepType === nextStepType);

    const nextActions = typeItem?.actions?.map(a => a.action as StepEditorDraft['action']) || defaultActionsByStepType[nextStepType];

    const preferredAction = nextActions.find(a => executableActionsSet.has(a)) || nextActions[0] || 'MOVE_TO_POINT';

    const defaultTimeout =

      preferredAction === 'ANALYZE_VISION' ? 15

      : preferredAction === 'WAIT' || preferredAction === 'CHECK_IF' ? 10

      : preferredAction === 'CAPTURE_MEDIA' ? 45

      : preferredAction === 'MOVE_TO_POINT' ? MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS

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

      : nextAction === 'MOVE_TO_POINT' ? MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS

      : 30;

    onChange({

      ...draft,

      action: nextAction,

      maxSpeed: nextAction === 'PATROL_ZONE' || nextAction === 'MOVE_TO_POINT' || nextAction === 'DOCK' ? 0.2 : draft.maxSpeed,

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

    !isExecutable ||

    !draft.name.trim() ||

    (isZone && !draft.zoneKey) ||

    (isNavEndpoint && !draft.endpointKey) ||

    (draft.action === 'WAIT' && !waitValid) ||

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

              {vi ? 'Chọn thao tác được hệ thống hỗ trợ.' : 'Choose an action supported by Backend. Automatic retry and input/output mapping are unavailable.'}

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

            />

          </label>

          <div className="grid gap-3 sm:grid-cols-2">

            <label className="block text-xs font-semibold text-slate-700">

              {vi ? 'Nhóm bước' : 'Step type'}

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

                    SENSE_AND_DETECT: vi ? 'Cảm biến & Camera' : 'Sense & AI Vision',

                    EXECUTE_ACTION: vi ? 'Hành động của Robot' : 'Execute Action (Media/TTS)',

                    NOTIFY: vi ? 'Sự kiện & Cảnh báo' : 'Notify & Alert'

                  };

                  return (

                    <option key={st} value={st}>

                      {item?.displayName || fallbackLabel[st]}

                    </option>

                  );

                })}

              </select>

            </label>

            <label className="block text-xs font-semibold text-slate-700">

              {vi ? 'Thao tác thực hiện' : 'Action'}

              <select

                className={`${field} mt-1.5`}

                value={draft.action}

                disabled={saving}

                onChange={event => handleActionChange(event.target.value as StepEditorDraft['action'])}

              >

                {availableActionCodes.map(actCode => (

                  <option key={actCode} value={actCode}>

                    {actionNames[actCode] || actCode}

                    {!executableActionsSet.has(actCode) && !vi ? ' (Draft)' : ''}

                  </option>

                ))}

              </select>

              <span className="mt-1 block text-[10px] leading-4 text-slate-500">

                {selectedAction?.description || (vi ? 'Thao tác được đồng bộ từ hệ thống.' : 'Action synced from Backend v2 catalog.')}

              </span>

            </label>

          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px]">

            <span className={vi ? 'font-semibold text-slate-600' : 'font-mono font-semibold text-slate-600'}>

              {vi
                ? ((selectedAction?.owner || (['CHECK_IF', 'LOG_EVENT', 'PUSH_ALERT'].includes(draft.action) ? 'BACKEND' : 'ROBOT')) === 'BACKEND' ? 'Hệ thống xử lý' : 'Robot thực hiện')
                : (selectedAction?.owner || (['CHECK_IF', 'LOG_EVENT', 'PUSH_ALERT'].includes(draft.action) ? 'BACKEND' : 'ROBOT'))}

            </span>

            <span

              className={`rounded-md px-2 py-0.5 font-semibold ${

                isExecutable ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'

              }`}

            >

              {isExecutable ? (vi ? 'Sẵn sàng chạy' : 'Executable (Handler v2)') : (vi ? 'Chỉ lưu nháp' : 'Draft only (No handler)')}

            </span>

          </div>

          {draft.stepType === 'NAVIGATE' && (

            <div className="rounded-xl border border-sky-100 bg-sky-50/70 p-3 text-[11px] leading-4 text-sky-800">

              <p className="font-semibold">{vi ? 'Lưu ý khi thiết lập di chuyển:' : 'Patrol MVP guidelines:'}</p>

              <p className="mt-0.5">

                {vi

                  ? 'Chọn điểm đến hoặc khu vực đã có thứ tự điểm tuần tra. Các thao tác chưa được hỗ trợ sẽ không xuất hiện trong danh sách.'

                  : 'Choose a destination or a Zone with ordered endpoints. Unsupported actions are omitted from the list.'}

              </p>

            </div>

          )}

          {/* 1. NAVIGATE: PATROL_ZONE */}

          {isZone && (

            <>

              <label className="block text-xs font-semibold text-slate-700">

                {vi ? 'Khu vực tuần tra' : 'Patrol zone'}

                <select className={`${field} mt-1.5`} value={draft.zoneKey} onChange={event => set('zoneKey', event.target.value)}>

                  <option value="">{vi ? 'Chọn khu vực trên bản đồ' : 'Choose a map zone'}</option>

                  {patrolZones.map(zone => (

                    <option key={zone.zoneId} value={zone.zoneKey}>

                      {zone.name || zone.zoneKey}

                    </option>

                  ))}

                </select>

              </label>

              <p className="text-xs text-slate-600">{vi ? 'Hệ thống sẽ chốt danh sách điểm đến của khu vực theo thứ tự khi nhiệm vụ bắt đầu. Tại mỗi điểm, robot đo cảm biến và chụp ảnh khi thấy người.' : 'Backend freezes the Zone endpoints in order when the Mission starts; the robot only receives coordinates. At every stop it reads sensors and captures/uploads on person detection.'}</p>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">

                <input type="checkbox" checked={draft.returnToStart} onChange={event => set('returnToStart', event.target.checked)} />

                {vi ? 'Quay lại điểm đến đầu tiên sau khi đi hết (chỉ khi khu vực có từ 2 điểm)' : 'Return to the first endpoint at the end (only when the Zone has 2+ endpoints)'}

              </label>

              {mapId && selectedZone && <ZoneEndpointOrderPanel key={selectedZone.zoneId} mapId={mapId} zoneId={selectedZone.zoneId} endpoints={endpoints} polygon={selectedZone.polygon} zoneType={selectedZone.zoneType} vi={vi} />}

              <fieldset className="space-y-2"><legend className="text-xs font-semibold">{vi ? 'Cảm biến tại mỗi điểm' : 'Sensors at every stop'}</legend>

                {['SMOKE','TEMPERATURE','HUMIDITY','AIR_QUALITY'].map(sensor => (
                  <label key={sensor} className="mr-3 inline-flex items-center gap-1 text-xs">
                    <input type="checkbox" checked={draft.sensors.includes(sensor)} onChange={event => set('sensors', event.target.checked ? [...draft.sensors, sensor] : draft.sensors.filter(s => s !== sensor))} />
                    {vi ? ({ SMOKE: 'Khói', TEMPERATURE: 'Nhiệt độ', HUMIDITY: 'Độ ẩm', AIR_QUALITY: 'Chất lượng không khí' }[sensor] || sensor) : sensor}
                  </label>
                ))}

              </fieldset>

            </>

          )}

          {/* 2. NAVIGATE: MOVE_TO_POINT / DOCK */}

          {isNavEndpoint && (

            <label className="block text-xs font-semibold text-slate-700">

              {vi ? (draft.action === 'DOCK' ? 'Điểm đỗ / trạm sạc' : 'Điểm đến trên bản đồ') : draft.action === 'DOCK' ? 'Dock destination' : 'Map destination'}

              <select className={`${field} mt-1.5`} value={draft.endpointKey} onChange={event => set('endpointKey', event.target.value)}>

                <option value="">{vi ? 'Chọn điểm trên bản đồ' : 'Choose a map endpoint'}</option>

                {destinationEndpoints.map(endpoint => (

                  <option key={endpoint.endpointId} value={endpoint.endpointKey}>

                    {endpoint.name || endpoint.endpointKey}{draft.action === 'DOCK' ? ` · ${vi ? (endpoint.endpointType === 'CHARGER' ? 'Trạm sạc' : endpoint.endpointType === 'PARK' ? 'Điểm đỗ' : endpoint.endpointType) : endpoint.endpointType}` : ''}

                  </option>

                ))}

              </select>

              {draft.action === 'DOCK' && (

                <span className="mt-1 block text-[10px] font-normal leading-4 text-slate-500">

                  {destinationEndpoints.length

                    ? (vi ? 'Chỉ hỗ trợ điểm trạm sạc hoặc điểm đỗ. Robot báo đã tới nơi; trạng thái sạc chưa được xác minh.' : 'CHARGER or PARK endpoints only. The robot reports arrival; charging is not verified.')

                    : (vi ? 'Bản đồ chưa có trạm sạc hoặc điểm đỗ nào. Hãy tạo trong Quản lý bản đồ.' : 'This map has no CHARGER or PARK endpoint. Create one in Mapping Studio.')}

                </span>

              )}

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

                  {vi ? `Giới hạn tối đa: <= ${maxSpeedLimit.toFixed(2)} m/s.` : `Maximum limit: <= ${maxSpeedLimit.toFixed(2)} m/s.`}

                </span>

              </label>

              <label className="text-xs font-semibold text-slate-700">

                {vi ? draft.action === 'PATROL_ZONE' ? 'Thời gian tối đa mỗi chặng (giây)' : 'Thời gian đi tối đa (1–600 giây)' : draft.action === 'PATROL_ZONE' ? 'Max time per leg (seconds)' : 'Max travel time (1–600 s)'}

                <input

                  className={`${field} mt-1.5`}

                  type="number"

                  min="1"

                  max={maxTimeoutSeconds(draft.action)}

                  step="1"

                  value={draft.timeoutSeconds}

                  onChange={event => set('timeoutSeconds', Number(event.target.value))}

                />

                {draft.action === 'MOVE_TO_POINT' && (

                  <span className="mt-1 block text-[10px] text-slate-500">

                    {vi ? `Robot tự dừng di chuyển nếu sau ${draft.timeoutSeconds} giây vẫn chưa tới điểm đích (mặc định 600 giây).` : `The robot stops moving if it does not arrive within ${draft.timeoutSeconds}s (default 600s).`}

                  </span>

                )}

              </label>

            </div>

          )}

          {/* 3. CONDITION: WAIT */}

          {draft.action === 'WAIT' && (

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-700">

              <p className="font-semibold text-slate-800">

                {vi ? 'Đứng chờ tại chỗ' : 'Hold position'}

              </p>

              <div className="mt-2 grid gap-3 sm:grid-cols-2">

                <label className="text-xs font-semibold text-slate-700">

                  {vi ? 'Thời lượng' : 'Duration'}

                  <input

                    className={`${field} mt-1`}

                    type="number"

                    min="1"

                    max={draft.waitUnit === 'MINUTES' ? WAIT_MAX_SECONDS / 60 : WAIT_MAX_SECONDS}

                    step="1"

                    value={draft.waitDurationSeconds}

                    onChange={event => set('waitDurationSeconds', Number(event.target.value))}

                  />

                </label>

                <label className="text-xs font-semibold text-slate-700">

                  {vi ? 'Đơn vị' : 'Unit'}

                  <select className={`${field} mt-1`} value={draft.waitUnit} onChange={event => set('waitUnit', event.target.value as WaitUnit)}>

                    <option value="SECONDS">{vi ? 'giây' : 'seconds'}</option>

                    <option value="MINUTES">{vi ? 'phút' : 'minutes'}</option>

                  </select>

                </label>

              </div>

              <p className={`mt-2 text-[11px] ${waitValid ? 'text-slate-500' : 'font-semibold text-rose-600'}`}>

                {waitValid

                  ? (vi ? `Robot đứng yên ${waitTotalSeconds} giây rồi chuyển bước. Hủy nhiệm vụ sẽ kết thúc chờ ngay.` : `The robot holds for ${waitTotalSeconds}s, then continues. Cancelling the mission ends the wait immediately.`)

                  : (vi ? `Chỉ nhận số nguyên ${WAIT_MIN_SECONDS}–${WAIT_MAX_SECONDS} giây (tối đa 60 phút).` : `Whole seconds ${WAIT_MIN_SECONDS}–${WAIT_MAX_SECONDS} only (60 minutes max).`)}

              </p>

            </div>

          )}

          {/* 4. CONDITION: CHECK_IF */}

          {draft.action === 'CHECK_IF' && (

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">

              <div className="grid gap-3 sm:grid-cols-3">

                <label className="text-xs font-semibold text-slate-700">

                  {vi ? 'Thông số kiểm tra' : 'Condition check'}

                  <input

                    className={`${field} mt-1`}

                    value={draft.leftOperand}

                    onChange={e => set('leftOperand', e.target.value)}

                  />

                </label>

                <label className="text-xs font-semibold text-slate-700">

                  {vi ? 'Điều kiện so sánh' : 'Comparison'}

                  <select

                    className={`${field} mt-1`}

                    value={draft.operator}

                    onChange={e => set('operator', e.target.value as StepEditorDraft['operator'])}

                  >

                    {(['EQ', 'NE', 'GT', 'GTE', 'LT', 'LTE', 'IN', 'NOT_IN'] as const).map(op => {

                      const opLabels: Record<string, { vi: string; en: string }> = {

                        EQ: { vi: 'Bằng (=)', en: 'Equal (=)' },

                        NE: { vi: 'Khác (≠)', en: 'Not equal (≠)' },

                        GT: { vi: 'Lớn hơn (>)', en: 'Greater than (>)' },

                        GTE: { vi: 'Lớn hơn hoặc bằng (≥)', en: 'Greater or equal (≥)' },

                        LT: { vi: 'Nhỏ hơn (<)', en: 'Less than (<)' },

                        LTE: { vi: 'Nhỏ hơn hoặc bằng (≤)', en: 'Less or equal (≤)' },

                        IN: { vi: 'Nằm trong danh sách', en: 'In list' },

                        NOT_IN: { vi: 'Không nằm trong danh sách', en: 'Not in list' },

                      };

                      return (

                        <option key={op} value={op}>

                          {vi ? opLabels[op]?.vi || op : opLabels[op]?.en || op}

                        </option>

                      );

                    })}

                  </select>

                </label>

                <label className="text-xs font-semibold text-slate-700">

                  {vi ? 'Giá trị so sánh' : 'Target value'}

                  <input

                    className={`${field} mt-1`}

                    value={draft.rightOperand}

                    onChange={e => set('rightOperand', e.target.value)}

                    placeholder={vi ? 'VD: true, 50...' : 'e.g. true, 50...'}

                  />

                </label>

              </div>

              <div className="flex flex-wrap gap-1.5 text-[10px]">

                <span className="text-slate-400">{vi ? 'Gợi ý biến từ bước trước:' : 'Suggested fields:'}</span>

                {['detected', 'unknown_person', 'count', 'smoke', 'temperature', 'humidity', 'air_quality_raw'].map(key => {
                  const chipLabelsVi: Record<string, string> = {
                    detected: 'Phát hiện người/vật',
                    unknown_person: 'Người lạ',
                    count: 'Số lượng',
                    smoke: 'Khói',
                    temperature: 'Nhiệt độ',
                    humidity: 'Độ ẩm',
                    air_quality_raw: 'Chất lượng không khí',
                  };
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => set('leftOperand', key)}
                      className={`rounded bg-white px-2 py-0.5 text-sky-700 ring-1 ring-slate-200 hover:bg-sky-50 ${vi ? 'font-sans' : 'font-mono'}`}
                    >
                      {vi ? (chipLabelsVi[key] || key) : key}
                    </button>
                  );
                })}

              </div>

              <div className="grid gap-3 sm:grid-cols-2">

                <label className="text-xs font-semibold text-slate-700">

                  {vi ? 'Khi điều kiện ĐÚNG' : 'When TRUE (onTrue)'}

                  <input

                    className={`${field} mt-1`}

                    value={draft.onTrue}

                    onChange={e => set('onTrue', e.target.value)}

                    placeholder={vi ? 'Tiếp tục, kết thúc hoặc tên bước sau' : 'CONTINUE, END, FAIL hoặc tên bước sau'}

                  />

                </label>

                <label className="text-xs font-semibold text-slate-700">

                  {vi ? 'Khi điều kiện SAI' : 'When FALSE (onFalse)'}

                  <input

                    className={`${field} mt-1`}

                    value={draft.onFalse}

                    onChange={e => set('onFalse', e.target.value)}

                    placeholder={vi ? 'Tiếp tục, kết thúc hoặc tên bước sau' : 'CONTINUE, END, FAIL hoặc tên bước sau'}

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

                  {vi ? 'Cảm biến cần đọc' : 'Sensors to read'}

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

                        <span>{vi ? ({ SMOKE: 'Khói', TEMPERATURE: 'Nhiệt độ', HUMIDITY: 'Độ ẩm', AIR_QUALITY: 'Chất lượng không khí' }[sensor] || sensor) : sensor}</span>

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

                  {vi ? 'Thời gian tối đa (giây)' : 'Max time (seconds)'}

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

                  {vi ? 'Chế độ quan sát camera' : 'Vision mode'}

                  <select

                    className={`${field} mt-1`}

                    value={draft.visionMode}

                    onChange={e => set('visionMode', e.target.value as StepEditorDraft['visionMode'])}

                  >

                    <option value="PERSON_DETECTION">{vi ? 'Phát hiện người' : 'Person detection'}</option>

                    <option value="FACE_DETECTION">{vi ? 'Phát hiện khuôn mặt' : 'Face detection'}</option>

                    <option value="FACE_RECOGNITION">{vi ? 'Nhận diện thành viên' : 'Member recognition'}</option>

                    <option value="MOTION">{vi ? 'Phát hiện chuyển động' : 'Motion detection'}</option>

                  </select>

                </label>

                {detectionMode(draft.visionMode) && (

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

                  {vi ? 'Thời gian chờ tối đa (1–30 giây)' : 'Timeout (1–30s)'}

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

          {draft.action === 'ANALYZE_VISION' && draft.visionMode === 'PERSON_DETECTION' && (

            <fieldset className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/50 p-3.5">

              <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">

                <input type="checkbox" checked={draft.evidenceEnabled} onChange={e => set('evidenceEnabled', e.target.checked)} />

                {vi ? 'Chụp và lưu ảnh bằng chứng khi phát hiện người' : 'Capture and upload evidence on person detection'}

              </label>

              {draft.evidenceEnabled && <>

                <p className="text-xs text-slate-600">{vi ? 'Chỉ tự động chụp ảnh đẹp nhất khi phát hiện có người. Hệ thống sẽ nhận diện khuôn mặt trước khi bước kiểm tra điều kiện chạy tiếp.' : 'BEST_SHOT · Capture only on detection. Backend analyzes identity before CHECK_IF continues.'}</p>

                <div className="grid grid-cols-2 gap-3">

                  <label className="text-xs font-semibold">{vi ? 'Cửa sổ chụp (1–10 giây)' : 'Capture window (1–10 seconds)'}

                    <input className={`${field} mt-1`} type="number" min={1} max={10} step={1} value={draft.evidenceDurationSeconds} onChange={e => set('evidenceDurationSeconds', Number(e.target.value))} />

                  </label>

                  <label className="text-xs font-semibold">{vi ? 'Số ảnh tối đa (1–3)' : 'Maximum images (1–3)'}

                    <input className={`${field} mt-1`} type="number" min={1} max={3} step={1} value={draft.evidenceMaxImages} onChange={e => set('evidenceMaxImages', Number(e.target.value))} />

                  </label>

                </div>

              </>}

            </fieldset>

          )}

          {/* 7. EXECUTE_ACTION: CAPTURE_MEDIA */}

          {draft.action === 'CAPTURE_MEDIA' && (

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">

              <div className="grid gap-3 sm:grid-cols-2">

                <label className="text-xs font-semibold text-slate-700">

                  {vi ? 'Chế độ ghi hình' : 'Capture mode'}

                  <select

                    className={`${field} mt-1`}

                    value={draft.captureMode}

                    onChange={e => set('captureMode', e.target.value as StepEditorDraft['captureMode'])}

                  >

                    <option value="SNAPSHOT">{vi ? 'Chụp ảnh' : 'Photo'}</option>

                    <option value="VIDEO">{vi ? 'Quay video' : 'Video clip'}</option>

                    <option value="STREAM">{vi ? 'Phát trực tiếp' : 'Live stream'}</option>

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

                  ? 'Robot sẽ chụp ảnh hoặc quay video từ camera trên thân máy và tự động lưu vào kho lưu trữ riêng tư của Nhà.'

                  : 'Robot captures from `/aurora/rgb/image_raw` and uploads to private House storage.'}

              </p>

            </div>

          )}

          {/* 8. EXECUTE_ACTION: PLAY_AUDIO */}

          {draft.action === 'PLAY_AUDIO' && (

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">

              <label className="block text-xs font-semibold text-slate-700">

                {vi ? 'Chế độ âm thanh' : 'Audio mode'}

                <div className="mt-1 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700">

                  <span>{vi ? 'Đọc văn bản thành giọng nói qua loa' : 'Text-to-Speech (TTS)'}</span>

                  <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">

                    {vi ? 'Khả thi trên Robot' : 'Executable'}

                  </span>

                </div>

              </label>

              <label className="block text-xs font-semibold text-slate-700">

                {vi ? 'Nội dung phát loa (1–200 ký tự)' : 'Speech content (1–200 chars)'}

                <input

                  className={`${field} mt-1`}

                  maxLength={200}

                  value={draft.audioContent}

                  onChange={e => set('audioContent', e.target.value)}

                />

              </label>

            </div>

          )}

          {/* 9. NOTIFY: LOG_EVENT */}

          {draft.action === 'LOG_EVENT' && (

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">

              <div className="grid gap-3 sm:grid-cols-2">

                <label className="text-xs font-semibold text-slate-700">

                  {vi ? 'Loại sự kiện' : 'Event type'}

                  <input

                    className={`${field} mt-1 font-mono`}

                    value={draft.eventType}

                    onChange={e => set('eventType', e.target.value.toUpperCase())}

                    placeholder={vi ? undefined : 'PATROL_CHECKPOINT'}

                  />

                </label>

                <label className="text-xs font-semibold text-slate-700">

                  {vi ? 'Mức độ' : 'Severity'}

                  <select

                    className={`${field} mt-1`}

                    value={draft.severity}

                    onChange={e => set('severity', e.target.value as StepEditorDraft['severity'])}

                  >

                    {(['INFO', 'LOW', 'MEDIUM', 'HIGH', 'WARNING', 'CRITICAL'] as const).map(sev => {

                      const sevLabels: Record<string, { vi: string; en: string }> = {

                        INFO: { vi: 'Thông tin', en: 'Info' },

                        LOW: { vi: 'Mức thấp', en: 'Low' },

                        MEDIUM: { vi: 'Trung bình', en: 'Medium' },

                        HIGH: { vi: 'Mức cao', en: 'High' },

                        WARNING: { vi: 'Cảnh báo', en: 'Warning' },

                        CRITICAL: { vi: 'Nghiêm trọng', en: 'Critical' },

                      };

                      return (

                        <option key={sev} value={sev}>

                          {vi ? sevLabels[sev]?.vi || sev : sevLabels[sev]?.en || sev}

                        </option>

                      );

                    })}

                  </select>

                </label>

              </div>

              <label className="block text-xs font-semibold text-slate-700">

                {vi ? 'Tiêu đề sự kiện (tùy chọn)' : 'Event title (optional)'}

                <input

                  className={`${field} mt-1`}

                  maxLength={255}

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

                  {vi ? 'Loại cảnh báo' : 'Alert type'}

                  <input

                    className={`${field} mt-1 font-mono`}

                    value={draft.alertType}

                    onChange={e => set('alertType', e.target.value.toUpperCase())}

                    placeholder={vi ? undefined : 'SECURITY_INTRUSION'}

                  />

                </label>

                <label className="text-xs font-semibold text-slate-700">

                  {vi ? 'Mức độ' : 'Severity'}

                  <select

                    className={`${field} mt-1`}

                    value={draft.severity}

                    onChange={e => set('severity', e.target.value as StepEditorDraft['severity'])}

                  >

                    {(['INFO', 'LOW', 'MEDIUM', 'HIGH', 'WARNING', 'CRITICAL'] as const).map(sev => {

                      const sevLabels: Record<string, { vi: string; en: string }> = {

                        INFO: { vi: 'Thông tin', en: 'Info' },

                        LOW: { vi: 'Mức thấp', en: 'Low' },

                        MEDIUM: { vi: 'Trung bình', en: 'Medium' },

                        HIGH: { vi: 'Mức cao', en: 'High' },

                        WARNING: { vi: 'Cảnh báo', en: 'Warning' },

                        CRITICAL: { vi: 'Nghiêm trọng', en: 'Critical' },

                      };

                      return (

                        <option key={sev} value={sev}>

                          {vi ? sevLabels[sev]?.vi || sev : sevLabels[sev]?.en || sev}

                        </option>

                      );

                    })}

                  </select>

                </label>

              </div>

              <label className="block text-xs font-semibold text-slate-700">

                {vi ? 'Tiêu đề cảnh báo (tùy chọn)' : 'Alert title (optional)'}

                <input

                  className={`${field} mt-1`}

                  maxLength={255}

                  value={draft.alertTitle}

                  onChange={e => set('alertTitle', e.target.value)}

                />

              </label>

              <label className="block text-xs font-semibold text-slate-700">

                {vi ? 'Nội dung cảnh báo gửi thành viên nhà (bắt buộc)' : 'Alert message'}

                <input

                  className={`${field} mt-1`}

                  maxLength={1000}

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

          {!isExecutable && (

            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-4 text-amber-900">

              {vi

                ? 'Hệ thống có thể lưu bản nháp với thao tác này, nhưng Robot hiện chưa hỗ trợ thực hiện thao tác hoặc chế độ này.'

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
  title,
  subNav,
  badge,
  action
}: {
  lang?: Language;
  title: string;
  subtitle?: string;
  onRefresh?: () => void;
  loading?: boolean;
  subNav?: React.ReactNode;
  badge?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="sr-only">{title}</span>
        {subNav}
        {badge}
      </div>
      {action && (
        <div className="flex flex-wrap items-center gap-2">
          {action}
        </div>
      )}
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

