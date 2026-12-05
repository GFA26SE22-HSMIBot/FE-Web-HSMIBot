import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  FileText,
  Flame,
  Layers,
  LoaderCircle,
  MapPin,
  Navigation,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Thermometer,
  Trash2,
  Volume2,
  X
} from 'lucide-react';
import { Language } from '../../../types';
import { EndpointView, ZoneView } from '../../../services/mappingApi';
import {
  WorkflowCompositeWrite,
  WorkflowDefinition,
  WorkflowStepWrite,
  workflowApi
} from '../../../services/workflowApi';
import { WorkflowRoutePreviewPanel } from '../components/RoutePlanPanels';
import { DOCK_ENDPOINT_TYPES, MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS, MOVE_TO_POINT_MAX_TIMEOUT_SECONDS, PATROL_DWELL_DEFAULT_SECONDS, PATROL_DWELL_MAX_SECONDS, PATROL_DWELL_MIN_SECONDS, WAIT_DEFAULT_SECONDS, WAIT_MAX_SECONDS, WAIT_MIN_SECONDS, waitDisplay, waitSeconds, type WaitUnit } from '../workflowContract';
import { navigableMoveEndpoints } from '../zoneEndpointCandidates';

interface Props {
  lang: Language;
  houseId: number;
  mode: 'create' | 'edit';
  initialWorkflow?: WorkflowDefinition | null;
  endpoints: EndpointView[];
  zones: ZoneView[];
  /** Map the endpoints/zones above belong to (workflow map; new workflows: the Active Map). */
  mapId?: number | null;
  mapName?: string | null;
  activeMapId?: number | null;
  maxSpeedLimit: number;
  onBack: () => void;
  onSaved: (workflow: WorkflowDefinition) => void;
}

export type QuickStepType =
  | 'MOVE_TO_POINT'
  | 'PATROL_ZONE'
  | 'CAPTURE_MEDIA'
  | 'READ_ENVIRONMENT'
  | 'PLAY_AUDIO'
  | 'WAIT'
  | 'DOCK';

interface UIWorkflowStep {
  id: string;
  name: string;
  action: QuickStepType;
  stepType: string;
  endpointKey?: string;
  zoneKey?: string;
  maxSpeed: number;
  timeoutSeconds: number;
  captureMode: 'SNAPSHOT' | 'VIDEO' | 'STREAM';
  captureDurationSeconds?: number;
  audioContent: string;
  sensors: string[];
  description: string;
  waitValue?: number;
  waitUnit?: WaitUnit;
  returnToStart?: boolean;
  dwellSeconds?: number;
}

const stepWaitSeconds = (step: UIWorkflowStep) => waitSeconds(Number(step.waitValue ?? WAIT_DEFAULT_SECONDS), step.waitUnit ?? 'SECONDS');

export const WorkflowEditorPage: React.FC<Props> = ({
  lang,
  houseId,
  mode,
  initialWorkflow,
  endpoints,
  zones,
  mapId = null,
  mapName = null,
  activeMapId = null,
  maxSpeedLimit,
  onBack,
  onSaved
}) => {
  const vi = lang === 'vi';
  const moveEndpoints = navigableMoveEndpoints(endpoints);
  const dockEndpoints = endpoints.filter(ep => DOCK_ENDPOINT_TYPES.has(ep.endpointType) && !ep.navigationBlocked);
  const patrolZones = zones.filter(z => z.zoneType === 'SPEED' || z.zoneType === 'FREE_SPEED');
  const defaultDockKey = dockEndpoints[0]?.endpointKey || '';
  const defaultMoveKey = moveEndpoints[0]?.endpointKey || '';

  // Chuyển đổi dữ liệu từ initialWorkflow (nếu có ở mode edit)
  const [name, setName] = useState(initialWorkflow?.name || '');
  const [description, setDescription] = useState(initialWorkflow?.description || '');
  const [activateNow, setActivateNow] = useState(initialWorkflow?.status === 'ACTIVE');

  // Load danh sách bước từ initialWorkflow nếu có
  const [steps, setSteps] = useState<UIWorkflowStep[]>(() => {
    if (!initialWorkflow?.tasks) return [];
    const result: UIWorkflowStep[] = [];
    initialWorkflow.tasks.forEach(t => {
      (t.steps || []).forEach(s => {
        const c = s.staticConfig || {};
        const action = (s.action || 'MOVE_TO_POINT') as QuickStepType;
        const validActions: QuickStepType[] = [
          'MOVE_TO_POINT',
          'PATROL_ZONE',
          'CAPTURE_MEDIA',
          'READ_ENVIRONMENT',
          'PLAY_AUDIO',
          'WAIT',
          'DOCK'
        ];
        const safeAction = validActions.includes(action) ? action : 'MOVE_TO_POINT';

        result.push({
          id: Math.random().toString(),
          name: s.name,
          action: safeAction,
          stepType: s.stepType || 'NAVIGATE',
          endpointKey: String(c.endpointKey || c.dockEndpointKey || (safeAction === 'DOCK' ? '' : endpoints[0]?.endpointKey) || ''),
          zoneKey: String(c.zoneKey || zones[0]?.zoneKey || ''),
          maxSpeed: Number(c.maxSpeed ?? (safeAction === 'PATROL_ZONE' ? 0.18 : 0.15)),
          timeoutSeconds: s.timeoutSeconds ?? (safeAction === 'MOVE_TO_POINT' ? MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS : 60),
          captureMode: c.mode === 'VIDEO' ? 'VIDEO' : (c.mode === 'STREAM' ? 'STREAM' : 'SNAPSHOT'),
          captureDurationSeconds: Number(c.durationSeconds ?? c.duration_seconds ?? 5),
          audioContent: String(c.content ?? ''),
          sensors: Array.isArray(c.sensors) ? c.sensors.map(String) : ['SMOKE', 'TEMPERATURE'],
          description: s.description || '',
          waitValue: waitDisplay(Number(c.durationSeconds ?? c.duration_seconds ?? WAIT_DEFAULT_SECONDS)).value,
          waitUnit: waitDisplay(Number(c.durationSeconds ?? c.duration_seconds ?? WAIT_DEFAULT_SECONDS)).unit,
          returnToStart: c.returnToStart === true,
          dwellSeconds: Number(c.dwellSeconds ?? PATROL_DWELL_DEFAULT_SECONDS)
        });
      });
    });
    return result;
  });

  const [savedSteps] = useState(() => JSON.stringify(steps));
  const stepsDirty = JSON.stringify(steps) !== savedSteps;
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Gợi ý kịch bản mẫu
  const applyTemplate = (templateKey: 'NIGHT_PATROL' | 'MORNING_CHECK' | 'FIRE_SCAN') => {
    const firstEp = defaultMoveKey;
    const secondEp = moveEndpoints[1]?.endpointKey || firstEp;
    const firstZone = zones[0]?.zoneKey || '';

    if (templateKey === 'NIGHT_PATROL') {
      setName(vi ? 'Tuần tra an ninh đêm' : 'Night Security Patrol');
      setDescription(vi ? 'Robot tuần tra các khu vực chính, chụp ảnh kiểm tra và tự về trạm sạc.' : 'Robot patrols key zones, captures snapshot and docks.');
      setSteps([
        {
          id: Math.random().toString(),
          name: vi ? 'Đi đến cửa chính' : 'Move to Main Entrance',
          action: 'MOVE_TO_POINT',
          stepType: 'NAVIGATE',
          endpointKey: firstEp,
          maxSpeed: 0.15,
          timeoutSeconds: MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS,
          captureMode: 'SNAPSHOT',
          audioContent: '',
          sensors: ['SMOKE', 'TEMPERATURE'],
          description: vi ? 'Kiểm tra chốt cửa' : 'Check door entrance'
        },
        {
          id: Math.random().toString(),
          name: vi ? 'Chụp ảnh kiểm tra an ninh' : 'Snapshot Check',
          action: 'CAPTURE_MEDIA',
          stepType: 'EXECUTE_ACTION',
          maxSpeed: 0.15,
          timeoutSeconds: 30,
          captureMode: 'SNAPSHOT',
          audioContent: '',
          sensors: [],
          description: vi ? 'Ghi nhận hiện trạng cửa' : 'Record entrance status'
        },
        ...(firstZone ? [{
          id: Math.random().toString(),
          name: vi ? 'Tuần tra khu vực chính' : 'Patrol Main Zone',
          action: 'PATROL_ZONE' as QuickStepType,
          stepType: 'NAVIGATE',
          zoneKey: firstZone,
          maxSpeed: 0.18,
          timeoutSeconds: 90,
          captureMode: 'SNAPSHOT' as const,
          audioContent: '',
          sensors: ['SMOKE', 'TEMPERATURE'],
          description: vi ? 'Quét không gian phòng' : 'Scan room area'
        }] : []),
        {
          id: Math.random().toString(),
          name: vi ? 'Quay về trạm sạc' : 'Return to Charger',
          action: 'DOCK',
          stepType: 'NAVIGATE',
          endpointKey: defaultDockKey,
          maxSpeed: 0.15,
          timeoutSeconds: 90,
          captureMode: 'SNAPSHOT',
          audioContent: '',
          sensors: [],
          description: vi ? 'Sạc pin sau hành trình' : 'Dock after patrol'
        }
      ]);
    } else if (templateKey === 'FIRE_SCAN') {
      setName(vi ? 'Kiểm tra rò rỉ khí & PCCC' : 'Fire & Gas Safety Check');
      setDescription(vi ? 'Kiểm tra nồng độ khói, nhiệt độ tại bếp và phòng khách.' : 'Scan smoke and temp levels in kitchen and living room.');
      setSteps([
        {
          id: Math.random().toString(),
          name: vi ? 'Di chuyển đến khu vực kiểm tra' : 'Go to check area',
          action: 'MOVE_TO_POINT',
          stepType: 'NAVIGATE',
          endpointKey: firstEp,
          maxSpeed: 0.15,
          timeoutSeconds: MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS,
          captureMode: 'SNAPSHOT',
          audioContent: '',
          sensors: [],
          description: ''
        },
        {
          id: Math.random().toString(),
          name: vi ? 'Đo cảm biến khói & nhiệt' : 'Read Environment Sensors',
          action: 'READ_ENVIRONMENT',
          stepType: 'SENSE_AND_DETECT',
          maxSpeed: 0.15,
          timeoutSeconds: 15,
          captureMode: 'SNAPSHOT',
          audioContent: '',
          sensors: ['SMOKE', 'TEMPERATURE', 'AIR_QUALITY'],
          description: vi ? 'Quét nồng độ khói và nhiệt độ' : 'Check smoke and temp'
        },
        {
          id: Math.random().toString(),
          name: vi ? 'Về dock sạc pin' : 'Return to Dock',
          action: 'DOCK',
          stepType: 'NAVIGATE',
          endpointKey: defaultDockKey,
          maxSpeed: 0.15,
          timeoutSeconds: 90,
          captureMode: 'SNAPSHOT',
          audioContent: '',
          sensors: [],
          description: ''
        }
      ]);
    } else if (templateKey === 'MORNING_CHECK') {
      setName(vi ? 'Chào buổi sáng & Kiểm tra phòng' : 'Morning Greeting & Inspection');
      setDescription(vi ? 'Robot đến phòng khách phát câu chào và chụp ảnh góc rộng.' : 'Robot visits living room, greets and takes photo.');
      setSteps([
        {
          id: Math.random().toString(),
          name: vi ? 'Đi đến phòng sinh hoạt' : 'Move to Living Room',
          action: 'MOVE_TO_POINT',
          stepType: 'NAVIGATE',
          endpointKey: secondEp,
          maxSpeed: 0.15,
          timeoutSeconds: MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS,
          captureMode: 'SNAPSHOT',
          audioContent: '',
          sensors: [],
          description: ''
        },
        {
          id: Math.random().toString(),
          name: vi ? 'Phát lời chào gia đình' : 'Speak Morning Greeting',
          action: 'PLAY_AUDIO',
          stepType: 'EXECUTE_ACTION',
          maxSpeed: 0.15,
          timeoutSeconds: 15,
          captureMode: 'SNAPSHOT',
          audioContent: vi ? 'Chào buổi sáng! Robot HSMIBot chúc cả nhà một ngày nhiều niềm vui.' : 'Good morning! Have a wonderful day.',
          sensors: [],
          description: ''
        },
        {
          id: Math.random().toString(),
          name: vi ? 'Quay về vị trí chờ' : 'Return to Charger',
          action: 'DOCK',
          stepType: 'NAVIGATE',
          endpointKey: defaultDockKey,
          maxSpeed: 0.15,
          timeoutSeconds: 90,
          captureMode: 'SNAPSHOT',
          audioContent: '',
          sensors: [],
          description: ''
        }
      ]);
    }
  };

  const waitStep = (): UIWorkflowStep => ({
    id: Math.random().toString(),
    name: vi ? 'Chờ tại chỗ' : 'Hold position',
    action: 'WAIT',
    stepType: 'CONDITION',
    maxSpeed: 0.15,
    timeoutSeconds: 10,
    captureMode: 'SNAPSHOT',
    audioContent: '',
    sensors: [],
    description: '',
    waitValue: WAIT_DEFAULT_SECONDS,
    waitUnit: 'SECONDS'
  });

  /** A hold between two steps, e.g. to scan for a person after arriving at a point. */
  const insertWaitAfter = (index: number) => {
    setSteps(prev => [...prev.slice(0, index + 1), waitStep(), ...prev.slice(index + 1)]);
  };

  const addQuickStep = (action: QuickStepType) => {
    const firstEp = defaultMoveKey;
    const firstZone = patrolZones[0]?.zoneKey || '';

    let newStep: UIWorkflowStep;
    if (action === 'MOVE_TO_POINT') {
      newStep = {
        id: Math.random().toString(),
        name: vi ? `Đi đến điểm ${steps.length + 1}` : `Go to Point ${steps.length + 1}`,
        action: 'MOVE_TO_POINT',
        stepType: 'NAVIGATE',
        endpointKey: firstEp,
        maxSpeed: 0.15,
        timeoutSeconds: MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS,
        captureMode: 'SNAPSHOT',
        audioContent: '',
        sensors: [],
        description: ''
      };
    } else if (action === 'PATROL_ZONE') {
      newStep = {
        id: Math.random().toString(),
        name: vi ? `Tuần tra khu vực ${steps.length + 1}` : `Patrol Zone ${steps.length + 1}`,
        action: 'PATROL_ZONE',
        stepType: 'NAVIGATE',
        zoneKey: firstZone,
        maxSpeed: 0.15,
        timeoutSeconds: 90,
        captureMode: 'SNAPSHOT',
        audioContent: '',
        sensors: [],
        description: '',
        dwellSeconds: PATROL_DWELL_DEFAULT_SECONDS
      };
    } else if (action === 'CAPTURE_MEDIA') {
      newStep = {
        id: Math.random().toString(),
        name: vi ? `Chụp ảnh kiểm tra` : `Capture Photo`,
        action: 'CAPTURE_MEDIA',
        stepType: 'EXECUTE_ACTION',
        maxSpeed: 0.15,
        timeoutSeconds: 30,
        captureMode: 'SNAPSHOT',
        captureDurationSeconds: 5,
        audioContent: '',
        sensors: [],
        description: ''
      };
    } else if (action === 'READ_ENVIRONMENT') {
      newStep = {
        id: Math.random().toString(),
        name: vi ? `Đo cảm biến môi trường` : `Read Environment Sensors`,
        action: 'READ_ENVIRONMENT',
        stepType: 'SENSE_AND_DETECT',
        maxSpeed: 0.15,
        timeoutSeconds: 15,
        captureMode: 'SNAPSHOT',
        audioContent: '',
        sensors: ['SMOKE', 'TEMPERATURE'],
        description: ''
      };
    } else if (action === 'WAIT') {
      newStep = waitStep();
    } else if (action === 'PLAY_AUDIO') {
      newStep = {
        id: Math.random().toString(),
        name: vi ? `Phát thông báo giọng nói` : `Play Voice Notification`,
        action: 'PLAY_AUDIO',
        stepType: 'EXECUTE_ACTION',
        maxSpeed: 0.15,
        timeoutSeconds: 15,
        captureMode: 'SNAPSHOT',
        audioContent: vi ? 'Robot đã hoàn thành kiểm tra khu vực.' : 'Check complete.',
        sensors: [],
        description: ''
      };
    } else {
      newStep = {
        id: Math.random().toString(),
        name: vi ? `Quay về trạm sạc` : `Return to Dock`,
        action: 'DOCK',
        stepType: 'NAVIGATE',
        endpointKey: defaultDockKey,
        maxSpeed: 0.15,
        timeoutSeconds: 90,
        captureMode: 'SNAPSHOT',
        audioContent: '',
        sensors: [],
        description: ''
      };
    }

    setSteps(prev => [...prev, newStep]);
  };

  const updateStep = (id: string, partial: Partial<UIWorkflowStep>) => {
    setSteps(prev => prev.map(s => (s.id === id ? { ...s, ...partial } : s)));
  };

  const removeStep = (id: string) => {
    setSteps(prev => prev.filter(s => s.id !== id));
  };

  const moveStep = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === steps.length - 1) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const next = [...steps];
    const temp = next[index];
    next[index] = next[targetIndex];
    next[targetIndex] = temp;
    setSteps(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!name.trim()) {
      setErrorMsg(vi ? 'Vui lòng nhập tên cho quy trình robot.' : 'Please enter a workflow name.');
      return;
    }

    if (steps.length === 0) {
      setErrorMsg(vi ? 'Vui lòng thêm ít nhất 1 bước hành động vào hành trình của robot.' : 'Please add at least one step.');
      return;
    }

    const compiledSteps: WorkflowStepWrite[] = [];

    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      let staticConfig: Record<string, unknown> = { schemaVersion: 1 };
      const speed = Math.min(Math.max(0.05, s.maxSpeed || 0.15), maxSpeedLimit || 0.2);

      if (s.action === 'MOVE_TO_POINT') {
        if (!s.endpointKey) {
          setErrorMsg(vi ? `Bước ${i + 1} (${s.name}): Chưa chọn điểm đến trên bản đồ.` : `Step ${i + 1}: No destination selected.`);
          return;
        }
        if (!Number.isInteger(s.timeoutSeconds) || s.timeoutSeconds < 1 || s.timeoutSeconds > MOVE_TO_POINT_MAX_TIMEOUT_SECONDS) {
          setErrorMsg(vi ? `Bước ${i + 1} (${s.name}): Thời hạn Nav2 phải là số nguyên 1–${MOVE_TO_POINT_MAX_TIMEOUT_SECONDS} giây.` : `Step ${i + 1}: Nav2 deadline must be an integer 1–${MOVE_TO_POINT_MAX_TIMEOUT_SECONDS} s.`);
          return;
        }
        staticConfig = {
          schemaVersion: 1,
          endpointKey: s.endpointKey,
          maxSpeed: speed
        };
      } else if (s.action === 'PATROL_ZONE') {
        if (!s.zoneKey) {
          setErrorMsg(vi ? `Bước ${i + 1} (${s.name}): Chưa chọn khu vực tuần tra.` : `Step ${i + 1}: No zone selected.`);
          return;
        }
        const dwell = Number(s.dwellSeconds ?? PATROL_DWELL_DEFAULT_SECONDS);
        if (!Number.isInteger(dwell) || dwell < PATROL_DWELL_MIN_SECONDS || dwell > PATROL_DWELL_MAX_SECONDS) {
          setErrorMsg(vi ? `Bước ${i + 1} (${s.name}): Thời gian dừng quét mỗi điểm phải là số giây nguyên ${PATROL_DWELL_MIN_SECONDS}–${PATROL_DWELL_MAX_SECONDS}.` : `Step ${i + 1}: Dwell per stop must be whole seconds ${PATROL_DWELL_MIN_SECONDS}–${PATROL_DWELL_MAX_SECONDS}.`);
          return;
        }
        // No sensor choice: every stop logs all sensors (the Backend default), which are read continuously anyway.
        staticConfig = {
          schemaVersion: 1,
          zoneKey: s.zoneKey,
          maxSpeed: speed,
          returnToStart: s.returnToStart === true,
          dwellSeconds: dwell
        };
      } else if (s.action === 'DOCK') {
        if (!s.endpointKey || !dockEndpoints.some(ep => ep.endpointKey === s.endpointKey)) {
          setErrorMsg(vi ? `Bước ${i + 1} (${s.name}): Chưa chọn Endpoint loại CHARGER hoặc PARK.` : `Step ${i + 1}: Choose a CHARGER or PARK endpoint.`);
          return;
        }
        if (!Number.isInteger(s.timeoutSeconds) || s.timeoutSeconds < 1 || s.timeoutSeconds > MOVE_TO_POINT_MAX_TIMEOUT_SECONDS) {
          setErrorMsg(vi ? `Bước ${i + 1} (${s.name}): Thời hạn Nav2 phải là số nguyên 1–${MOVE_TO_POINT_MAX_TIMEOUT_SECONDS} giây.` : `Step ${i + 1}: Nav2 deadline must be an integer 1–${MOVE_TO_POINT_MAX_TIMEOUT_SECONDS} s.`);
          return;
        }
        staticConfig = {
          schemaVersion: 1,
          dockEndpointKey: s.endpointKey,
          maxSpeed: speed
        };
      } else if (s.action === 'CAPTURE_MEDIA') {
        const mode = s.captureMode || 'SNAPSHOT';
        if (mode === 'VIDEO') {
          const dur = Math.max(1, Math.min(60, Number(s.captureDurationSeconds) || 5));
          staticConfig = {
            schemaVersion: 1,
            mode: 'VIDEO',
            durationSeconds: dur
          };
        } else {
          staticConfig = {
            schemaVersion: 1,
            mode
          };
        }
      } else if (s.action === 'READ_ENVIRONMENT') {
        staticConfig = {
          schemaVersion: 1,
          sensors: s.sensors && s.sensors.length ? s.sensors : ['SMOKE', 'TEMPERATURE'],
          durationSeconds: 5,
          sampleIntervalMs: 500
        };
      } else if (s.action === 'WAIT') {
        const seconds = stepWaitSeconds(s);
        if (!Number.isInteger(seconds) || seconds < WAIT_MIN_SECONDS || seconds > WAIT_MAX_SECONDS) {
          setErrorMsg(vi ? `Bước ${i + 1} (${s.name}): Thời gian chờ phải là số giây nguyên ${WAIT_MIN_SECONDS}–${WAIT_MAX_SECONDS} (tối đa 60 phút).` : `Step ${i + 1}: Wait must be whole seconds ${WAIT_MIN_SECONDS}–${WAIT_MAX_SECONDS} (60 min max).`);
          return;
        }
        staticConfig = {
          schemaVersion: 1,
          durationSeconds: seconds
        };
      } else if (s.action === 'PLAY_AUDIO') {
        staticConfig = {
          schemaVersion: 1,
          mode: 'TTS',
          content: s.audioContent?.trim() || (vi ? 'Robot đang tuần tra.' : 'Robot is patrolling.')
        };
      }

      compiledSteps.push({
        name: s.name.trim() || `Bước ${i + 1}`,
        stepType: s.stepType,
        action: s.action,
        description: s.description?.trim() || '',
        timeoutSeconds: s.timeoutSeconds || 60,
        retryCount: 0,
        retryDelaySeconds: 0,
        status: 'ENABLED',
        staticConfig,
        inputContract: {},
        outputMapping: {}
      });
    }

    const payload: WorkflowCompositeWrite = {
      name: name.trim(),
      description: description.trim(),
      template: false,
      activateNow,
      variableContract: {},
      steps: compiledSteps,
      ...(mapId != null ? { mapId } : {})
    };

    setSubmitting(true);
    try {
      let saved: WorkflowDefinition;
      if (mode === 'edit' && initialWorkflow) {
        saved = await workflowApi.updateComposite(houseId, initialWorkflow.workflowId, payload);
      } else {
        saved = await workflowApi.createComposite(houseId, payload);
      }
      onSaved(saved);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : (vi ? 'Có lỗi xảy ra khi lưu quy trình.' : 'Failed to save workflow.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-7 space-y-6 animate-in fade-in duration-200">
      {/* TOP BAR / BREADCRUMB */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 hover:border-slate-300 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            {vi ? 'Quay lại danh sách' : 'Back to list'}
          </button>
          <div className="h-5 w-px bg-slate-200" />
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              {mode === 'edit'
                ? (vi ? `Chỉnh sửa quy trình: ${initialWorkflow?.name || ''}` : `Edit Workflow: ${initialWorkflow?.name || ''}`)
                : (vi ? 'Thiết kế quy trình robot mới' : 'Create New Robot Workflow')}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {vi ? 'Xây dựng kịch bản di chuyển và các hành động thông minh cho robot trong một form duy nhất.' : 'Configure robot movement route and smart actions.'}
            </p>
            <p className="text-[11px] mt-1 font-semibold text-sky-700">
              {mapId != null
                ? (vi ? `Bản đồ của quy trình: ${mapName ?? `#${mapId}`}${mapId === activeMapId ? ' (Active Map)' : ' — không phải Active Map, quy trình chưa chạy được cho tới khi bản đồ này được kích hoạt'}`
                  : `Workflow map: ${mapName ?? `#${mapId}`}${mapId === activeMapId ? ' (Active Map)' : ' — not the Active Map'}`)
                : (vi ? 'Nhà chưa có Active Map: chỉ chọn được điểm đến sau khi kích hoạt một bản đồ.' : 'No Active Map yet.')}
            </p>
          </div>
        </div>

        {/* NÚT LƯU Ở TRÊN GÓC PHẢI */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            disabled={submitting}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition disabled:opacity-50"
          >
            {vi ? 'Hủy' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-sky-600/20 hover:bg-sky-700 transition disabled:opacity-50"
          >
            {submitting ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" />
                {vi ? 'Đang lưu...' : 'Saving...'}
              </>
            ) : (
              <>
                <Check className="h-4 w-4" />
                {mode === 'edit' ? (vi ? 'Lưu thay đổi' : 'Save Changes') : (vi ? 'Lưu toàn bộ quy trình' : 'Save Entire Workflow')}
              </>
            )}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 p-4 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
          <div>
            <p className="font-bold">{vi ? 'Chưa thể lưu quy trình' : 'Cannot save workflow'}</p>
            <p className="mt-0.5 leading-relaxed">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* FORM BODY: 2 CỘT */}
      <div className="grid gap-6 lg:grid-cols-[1fr_360px] items-start">
        {/* CỘT TRÁI: LỘ TRÌNH DI CHUYỂN & HÀNH ĐỘNG */}
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {vi ? 'Lộ trình di chuyển & Hành động của Robot' : 'Route & Execution Steps'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {vi ? 'Robot sẽ thực hiện tuần tự các bước từ trên xuống dưới.' : 'Robot will execute steps sequentially.'}
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
              {steps.length} {vi ? 'bước' : 'steps'}
            </span>
          </div>

          {/* TIMELINE LIST */}
          <div className="space-y-3">
            {steps.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white p-8 text-center shadow-2xs">
                <p className="text-sm font-semibold text-slate-700">
                  {vi ? 'Chưa có bước nào trong lộ trình' : 'No steps in route yet'}
                </p>
                <p className="mt-1 text-xs text-slate-400 max-w-sm">
                  {vi ? 'Chọn một hành động bên dưới để thêm bước đầu tiên cho robot.' : 'Select an action below to add the first step.'}
                </p>
              </div>
            ) : (
              steps.map((step, idx) => (
                <React.Fragment key={step.id}>
                {idx > 0 && steps[idx - 1].action !== 'WAIT' && step.action !== 'WAIT' && (
                  <div className="flex justify-center -my-1">
                    <button
                      type="button"
                      onClick={() => insertWaitAfter(idx - 1)}
                      className="rounded-full border border-dashed border-slate-300 bg-white px-3 py-1 text-[11px] font-semibold text-slate-500 hover:border-sky-400 hover:text-sky-700 transition"
                    >
                      {vi ? `+ Chờ ${WAIT_DEFAULT_SECONDS} giây tại đây` : `+ Wait ${WAIT_DEFAULT_SECONDS} s here`}
                    </button>
                  </div>
                )}
                <div
                  className="flex items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4.5 shadow-2xs hover:border-slate-300 transition"
                >
                  {/* Step Number Badge */}
                  <div className="grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-slate-800 text-xs font-bold text-white shadow-2xs">
                    {idx + 1}
                  </div>

                  {/* Step Body */}
                  <div className="min-w-0 flex-1 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={step.name}
                          onChange={e => updateStep(step.id, { name: e.target.value })}
                          className="font-bold text-sm text-slate-900 bg-transparent hover:bg-slate-100/70 focus:bg-white rounded-lg px-2 py-0.5 outline-none border border-transparent focus:border-sky-300 transition"
                        />
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {step.action === 'MOVE_TO_POINT' && (vi ? 'Đi đến điểm' : 'Waypoint')}
                          {step.action === 'PATROL_ZONE' && (vi ? 'Tuần tra khu vực' : 'Patrol Zone')}
                          {step.action === 'CAPTURE_MEDIA' && (
                            step.captureMode === 'VIDEO'
                              ? (vi ? 'Quay video' : 'Video Clip')
                              : step.captureMode === 'STREAM'
                              ? (vi ? 'Phát trực tiếp' : 'Live Stream')
                              : (vi ? 'Chụp ảnh' : 'Snapshot')
                          )}
                          {step.action === 'READ_ENVIRONMENT' && (vi ? 'Quét cảm biến' : 'Environment')}
                          {step.action === 'PLAY_AUDIO' && (vi ? 'Phát giọng nói' : 'Voice')}
                          {step.action === 'WAIT' && (vi ? `Chờ ${stepWaitSeconds(step)} giây` : `Wait ${stepWaitSeconds(step)} s`)}
                          {step.action === 'DOCK' && (vi ? 'Về trạm sạc' : 'Dock')}
                        </span>
                      </div>

                      {/* Controls: Up, Down, Delete */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveStep(idx, 'up')}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-30 transition"
                          title={vi ? 'Di chuyển lên' : 'Move up'}
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === steps.length - 1}
                          onClick={() => moveStep(idx, 'down')}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-30 transition"
                          title={vi ? 'Di chuyển xuống' : 'Move down'}
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeStep(step.id)}
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600 transition"
                          title={vi ? 'Xóa bước này' : 'Delete step'}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* FIELDS CỤ THỂ THEO TỪNG ACTION */}
                    <div className="grid gap-3.5 sm:grid-cols-2 text-xs">
                      {step.action === 'MOVE_TO_POINT' && (
                        <>
                          <div className="space-y-1.5 sm:col-span-2">
                            <label className="text-xs font-semibold text-slate-700">
                              {vi ? 'Điểm đến trên bản đồ *' : 'Select Destination *'}
                            </label>
                            <select
                              value={step.endpointKey || ''}
                              onChange={e => updateStep(step.id, { endpointKey: e.target.value })}
                              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10 font-medium"
                            >
                              {moveEndpoints.map(ep => (
                                <option key={ep.endpointKey} value={ep.endpointKey}>
                                  {ep.name || ep.endpointKey}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-slate-500">
                              {vi ? 'Tốc độ di chuyển' : 'Speed'}
                            </label>
                            <select
                              value={step.maxSpeed}
                              onChange={e => updateStep(step.id, { maxSpeed: Number(e.target.value) })}
                              className="h-8.5 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-xs text-slate-700"
                            >
                              <option value={0.1}>{vi ? 'Chậm (0.10 m/s)' : 'Slow (0.10 m/s)'}</option>
                              <option value={0.15}>{vi ? 'Tiêu chuẩn (0.15 m/s)' : 'Normal (0.15 m/s)'}</option>
                              <option value={0.2}>{vi ? 'Nhanh (0.20 m/s)' : 'Fast (0.20 m/s)'}</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-slate-500">
                              {vi ? 'Thời hạn thực thi Nav2 (giây)' : 'Nav2 execution deadline (seconds)'}
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={MOVE_TO_POINT_MAX_TIMEOUT_SECONDS}
                              step={1}
                              value={step.timeoutSeconds}
                              onChange={e => updateStep(step.id, { timeoutSeconds: Number(e.target.value) })}
                              className="h-8.5 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-xs text-slate-700"
                            />
                            <p className="text-[10px] leading-4 text-slate-500">
                              {vi
                                ? `1–${MOVE_TO_POINT_MAX_TIMEOUT_SECONDS} giây, mặc định ${MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS}. Robot hủy mục tiêu nếu chưa tới đích sau thời hạn này, tính từ khi Nav2 chấp nhận mục tiêu.`
                                : `1–${MOVE_TO_POINT_MAX_TIMEOUT_SECONDS} s, default ${MOVE_TO_POINT_DEFAULT_TIMEOUT_SECONDS}. The robot cancels the goal if not arrived within this deadline, measured from Nav2 goal acceptance.`}
                            </p>
                          </div>
                        </>
                      )}

                      {step.action === 'PATROL_ZONE' && (
                        <>
                          <div className="space-y-1.5 sm:col-span-2">
                            <label className="text-xs font-semibold text-slate-700">
                              {vi ? 'Khu vực tuần tra *' : 'Select Zone *'}
                            </label>
                            <select
                              value={step.zoneKey || ''}
                              onChange={e => updateStep(step.id, { zoneKey: e.target.value })}
                              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10 font-medium"
                            >
                              {patrolZones.map(z => (
                                <option key={z.zoneKey} value={z.zoneKey}>
                                  {z.name || z.zoneKey}
                                </option>
                              ))}
                            </select>
                            {patrolZones.length === 0 ? (
                              <p className="text-[11px] text-amber-700">
                                {vi ? 'Chỉ Zone SPEED / FREE_SPEED mới tuần tra được. Hãy gán WAYPOINT trong Mapping Studio.' : 'Only SPEED / FREE_SPEED zones can be patrolled. Assign WAYPOINT stops in Mapping Studio.'}
                              </p>
                            ) : null}
                          </div>
                          <label className="sm:col-span-2 flex items-center gap-2 text-xs font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={step.returnToStart === true}
                              onChange={e => updateStep(step.id, { returnToStart: e.target.checked })}
                              className="rounded border-slate-300 text-sky-600"
                            />
                            {vi ? 'Quay lại Endpoint đầu tiên sau khi đi hết (Zone có từ 2 điểm)' : 'Return to the first endpoint at the end (Zones with 2+ endpoints)'}
                          </label>
                          <div className="space-y-1.5 sm:col-span-2">
                            <label className="text-xs font-semibold text-slate-700">
                              {vi ? 'Dừng quét tại mỗi điểm (giây)' : 'Dwell at each stop (s)'}
                            </label>
                            <input
                              type="number"
                              min={PATROL_DWELL_MIN_SECONDS}
                              max={PATROL_DWELL_MAX_SECONDS}
                              step={1}
                              value={step.dwellSeconds ?? PATROL_DWELL_DEFAULT_SECONDS}
                              onChange={e => updateStep(step.id, { dwellSeconds: Number(e.target.value) })}
                              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10 font-medium"
                            />
                            <p className="text-[11px] text-slate-500">
                              {vi
                                ? `Tại mỗi điểm đến của khu vực, Robot dừng lại ghi cảm biến và quét người tối đa thời gian này (${PATROL_DWELL_MIN_SECONDS}–${PATROL_DWELL_MAX_SECONDS} giây); thấy người thì chụp ảnh rồi đi tiếp.`
                                : `At each endpoint of the zone the robot stops, logs the sensors and watches for a person up to this long (${PATROL_DWELL_MIN_SECONDS}–${PATROL_DWELL_MAX_SECONDS} s); a person is photographed and the patrol goes on.`}
                            </p>
                          </div>
                        </>
                      )}

                      {step.action === 'DOCK' && (
                        <div className="space-y-1.5 sm:col-span-2">
                          <label className="text-xs font-semibold text-slate-700">
                            {vi ? 'Điểm đỗ (Endpoint CHARGER / PARK) *' : 'Dock endpoint (CHARGER / PARK) *'}
                          </label>
                          <select
                            value={step.endpointKey || ''}
                            onChange={e => updateStep(step.id, { endpointKey: e.target.value })}
                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus:border-sky-500 font-medium"
                          >
                            <option value="">{vi ? 'Chọn điểm đỗ' : 'Choose a dock endpoint'}</option>
                            {dockEndpoints.map(ep => (
                              <option key={ep.endpointKey} value={ep.endpointKey}>
                                {ep.name || ep.endpointKey} · {ep.endpointType}
                              </option>
                            ))}
                          </select>
                          <p className="text-[10px] leading-4 text-slate-500">
                            {dockEndpoints.length
                              ? (vi ? 'Robot đi tới điểm đỗ và báo đã tới nơi; trạng thái sạc pin chưa được xác minh.' : 'The robot drives to the dock endpoint and reports arrival; charging is not verified.')
                              : (vi ? 'Bản đồ chưa có Endpoint loại CHARGER hoặc PARK. Hãy tạo trong Mapping Studio.' : 'This map has no CHARGER or PARK endpoint. Create one in Mapping Studio.')}
                          </p>
                        </div>
                      )}

                      {step.action === 'CAPTURE_MEDIA' && (
                        <div className="space-y-3 sm:col-span-2">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-slate-700">
                                {vi ? 'Phương thức ghi hình' : 'Capture Mode'}
                              </label>
                              <select
                                value={step.captureMode || 'SNAPSHOT'}
                                onChange={e => {
                                  const m = e.target.value as 'SNAPSHOT' | 'VIDEO' | 'STREAM';
                                  updateStep(step.id, {
                                    captureMode: m,
                                    name: m === 'VIDEO'
                                      ? (vi ? 'Quay video kiểm tra' : 'Record Video Clip')
                                      : m === 'STREAM'
                                      ? (vi ? 'Phát trực tiếp camera' : 'Stream Live Video')
                                      : (vi ? 'Chụp ảnh kiểm tra' : 'Capture Photo')
                                  });
                                }}
                                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 bg-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              >
                                <option value="SNAPSHOT">{vi ? 'Chụp ảnh' : 'Snapshot'}</option>
                                <option value="VIDEO">{vi ? 'Quay video' : 'Video clip'}</option>
                                <option value="STREAM">{vi ? 'Phát trực tiếp' : 'Live stream'}</option>
                              </select>
                            </div>

                            {step.captureMode === 'VIDEO' && (
                              <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-slate-700">
                                  {vi ? 'Thời lượng video (giây)' : 'Duration (seconds)'}
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={60}
                                  value={step.captureDurationSeconds || 5}
                                  onChange={e => updateStep(step.id, { captureDurationSeconds: Math.max(1, Math.min(60, Number(e.target.value) || 5)) })}
                                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 bg-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                />
                              </div>
                            )}
                          </div>

                          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                            {step.captureMode === 'VIDEO'
                              ? (vi ? 'Quay video hiện trường (từ 1 - 15 giây) và tải lên lưu trữ đám mây an toàn.' : 'Record high-definition video clip and archive safely.')
                              : step.captureMode === 'STREAM'
                              ? (vi ? 'Yêu cầu mở luồng truyền hình ảnh trực tiếp (Live Stream) từ camera robot.' : 'Request live camera video stream from robot.')
                              : (vi ? 'Chụp ảnh hiện trường góc rộng (Snapshot) và lưu trữ tự động vào nhật ký an ninh.' : 'Capture wide-angle snapshot and archive automatically.')}
                          </p>
                        </div>
                      )}

                      {step.action === 'READ_ENVIRONMENT' && (
                        <div className="space-y-1.5 sm:col-span-2">
                          <label className="text-xs font-semibold text-slate-700">
                            {vi ? 'Chọn các cảm biến đo đạc' : 'Sensors'}
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {['SMOKE', 'TEMPERATURE', 'AIR_QUALITY'].map(sensor => {
                              const checked = step.sensors.includes(sensor);
                              return (
                                <label
                                  key={sensor}
                                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs cursor-pointer transition ${
                                    checked
                                      ? 'border-amber-500 bg-amber-50 text-amber-900 font-semibold'
                                      : 'border-slate-200 bg-white text-slate-600'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      const next = checked
                                        ? step.sensors.filter(s => s !== sensor)
                                        : [...step.sensors, sensor];
                                      updateStep(step.id, { sensors: next });
                                    }}
                                    className="rounded border-slate-300 text-amber-600"
                                  />
                                  {sensor === 'SMOKE' && (vi ? 'Cảm biến khói' : 'Smoke')}
                                  {sensor === 'TEMPERATURE' && (vi ? 'Nhiệt độ' : 'Temperature')}
                                  {sensor === 'AIR_QUALITY' && (vi ? 'Chất lượng không khí' : 'Air quality')}
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {step.action === 'WAIT' && (
                        <>
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-slate-500">{vi ? 'Thời lượng chờ' : 'Wait duration'}</label>
                            <input
                              type="number"
                              min={1}
                              max={step.waitUnit === 'MINUTES' ? WAIT_MAX_SECONDS / 60 : WAIT_MAX_SECONDS}
                              step={1}
                              value={step.waitValue ?? WAIT_DEFAULT_SECONDS}
                              onChange={e => updateStep(step.id, { waitValue: Number(e.target.value) })}
                              className="h-8.5 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-xs text-slate-700"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-slate-500">{vi ? 'Đơn vị' : 'Unit'}</label>
                            <select
                              value={step.waitUnit ?? 'SECONDS'}
                              onChange={e => updateStep(step.id, { waitUnit: e.target.value as WaitUnit })}
                              className="h-8.5 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-xs text-slate-700"
                            >
                              <option value="SECONDS">{vi ? 'giây' : 'seconds'}</option>
                              <option value="MINUTES">{vi ? 'phút' : 'minutes'}</option>
                            </select>
                          </div>
                          <p className="sm:col-span-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                            {vi
                              ? `Robot đứng yên ${stepWaitSeconds(step)} giây (cho phép ${WAIT_MIN_SECONDS}–${WAIT_MAX_SECONDS} giây). Hủy Mission sẽ dừng chờ ngay.`
                              : `The robot holds for ${stepWaitSeconds(step)} s (allowed ${WAIT_MIN_SECONDS}–${WAIT_MAX_SECONDS} s). Cancelling ends the wait immediately.`}
                          </p>
                        </>
                      )}

                      {step.action === 'PLAY_AUDIO' && (
                        <div className="space-y-1.5 sm:col-span-2">
                          <label className="text-xs font-semibold text-slate-700">
                            {vi ? 'Câu nói phát ra từ loa robot (TTS) *' : 'Spoken Voice Message *'}
                          </label>
                          <input
                            type="text"
                            value={step.audioContent}
                            onChange={e => updateStep(step.id, { audioContent: e.target.value })}
                            placeholder={vi ? 'Ví dụ: Robot đã hoàn tất kiểm tra phòng khách.' : 'e.g., Living room check complete.'}
                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus:border-sky-500 font-medium"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                </React.Fragment>
              ))
            )}
          </div>

          {/* QUICK ACTION DOCK */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {vi ? 'Thêm hành động vào lộ trình' : 'Add Step to Route'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => addQuickStep('MOVE_TO_POINT')}
                className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs hover:bg-white hover:border-sky-300 hover:text-sky-700 transition"
              >
                {vi ? 'Đi đến điểm' : 'Waypoint'}
              </button>
              <button
                type="button"
                onClick={() => addQuickStep('PATROL_ZONE')}
                className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs hover:bg-white hover:border-sky-300 hover:text-sky-700 transition"
              >
                {vi ? 'Tuần tra khu vực' : 'Patrol Zone'}
              </button>
              <button
                type="button"
                onClick={() => addQuickStep('WAIT')}
                className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs hover:bg-white hover:border-sky-300 hover:text-sky-700 transition"
              >
                {vi ? 'Chờ tại chỗ' : 'Wait'}
              </button>
              <button
                type="button"
                onClick={() => addQuickStep('DOCK')}
                className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs hover:bg-white hover:border-sky-300 hover:text-sky-700 transition"
              >
                {vi ? 'Về trạm sạc' : 'Return to Dock'}
              </button>
            </div>
          </div>
        </div>

        {/* CỘT PHẢI: THÔNG TIN KỊCH BẢN & CÀI ĐẶT */}
        <div className="space-y-4">
          {/* Card Thông tin chung */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              {vi ? 'Thông tin kịch bản' : 'Workflow Info'}
            </h4>



            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                {vi ? 'Tên quy trình *' : 'Workflow Name *'}
              </label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder={vi ? 'Ví dụ: Tuần tra tầng 1 ban đêm' : 'e.g., Night Patrol Floor 1'}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-900 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10"
              />
            </div>

            

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                {vi ? 'Ghi chú / Mô tả' : 'Description'}
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder={vi ? 'Mô tả ngắn gọn...' : 'Brief note...'}
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-800 outline-none transition focus:border-sky-500"
              />
            </div>
          </div>

          {mode === 'edit' && initialWorkflow && (
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                {vi ? 'Xem trước lộ trình' : 'Route preview'}
              </h4>
              <WorkflowRoutePreviewPanel houseId={houseId} workflowId={initialWorkflow.workflowId} vi={vi} stale={stepsDirty} />
            </div>
          )}

          {/* Card Tùy chọn kích hoạt */}
          <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/50 p-4 shadow-2xs">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={activateNow}
                onChange={e => setActivateNow(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <p className="text-xs font-bold text-emerald-950">
                  {vi ? '🚀 Kích hoạt ngay sau khi lưu' : '🚀 Activate immediately'}
                </p>
                <p className="text-[11px] text-emerald-800/80 leading-relaxed mt-0.5">
                  {vi ? 'Sẵn sàng khởi chạy ngay mà không cần qua thao tác kích hoạt phụ.' : 'Ready to run immediately.'}
                </p>
              </div>
            </label>
          </div>

          {/* Nút lưu ở chân cột */}
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 py-3 text-xs font-bold text-white shadow-md shadow-sky-600/20 hover:bg-sky-700 transition disabled:opacity-50"
          >
            {submitting ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" />
                {vi ? 'Đang lưu quy trình...' : 'Saving...'}
              </>
            ) : (
              <>
                <Check className="h-4 w-4" />
                {mode === 'edit' ? (vi ? 'Lưu thay đổi quy trình' : 'Save Changes') : (vi ? 'Lưu toàn bộ quy trình' : 'Save Entire Workflow')}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
