import type { RobotCurrentZone } from './robotApi';
import { authApi } from './authApi';
import { readApiError } from './apiErrors';

/**
 * Mission Route Plan (schema 1) as returned by the Backend. A plan is what the Backend resolved and
 * froze when the Mission started; it never claims where the Robot actually drove.
 */
export type RouteRuleType = 'SPEED_LIMIT' | 'FREE_SPEED' | 'KEEP_OUT';
export type RouteEnforcement = 'ROBOT_SPEED_ZONE' | 'PLAN_VALIDATION' | 'DISABLED';
export type RouteTargetKind = 'ENDPOINT' | 'MAP_TARGET' | 'PATROL_ENDPOINT' | 'PATROL_RETURN' | 'DOCK';
export type RouteTargetStatus = 'PENDING' | 'ACTIVE' | 'REACHED' | 'FAILED' | 'NOT_COMPLETED' | 'CANCELLED' | 'SKIPPED';
export type RouteEvidenceSource = 'STEP_RESULT' | 'STEP_STATUS' | 'TELEMETRY_PLAN_GOAL' | 'ORDER_INFERRED' | 'NONE';

export interface RoutePolicy {
  policyId: string;
  zoneId: number;
  zoneKey: string;
  zoneName: string;
  ruleType: RouteRuleType;
  maxLinearVelocity: number | null;
  maxAngularVelocity: number | null;
  polygon: number[][];
  enforcedPolygon: number[][] | null;
  enforcement: RouteEnforcement;
}

export interface RouteStepPlan {
  missionStepId: number | null;
  workflowStepId: number;
  name: string;
  action: string;
  zoneId: number | null;
  zoneKey: string | null;
  returnToStart: boolean | null;
  targetSeqs: number[];
  conditional: boolean;
}

export interface RouteTarget {
  seq: number;
  missionStepId: number | null;
  workflowStepId: number;
  action: string;
  kind: RouteTargetKind;
  indexInStep: number;
  endpointId: number | null;
  endpointKey: string | null;
  endpointName: string | null;
  endpointType: string | null;
  zoneId: number | null;
  x: number;
  y: number;
  yaw: number;
  policyIds: string[];
  conditional: boolean;
}

export interface RouteSegment {
  fromSeq: number | null;
  toSeq: number;
  crossesPolicyIds: string[];
  approximation: 'STRAIGHT_LINE' | string;
}

export interface RouteIssue {
  code: string;
  message: string;
  workflowStepId: number | null;
  targetSeq: number | null;
}

export interface RoutePlan {
  schemaVersion: number;
  planId: string;
  planVersion: number;
  missionId: number | null;
  workflowId: number | null;
  mapId: number;
  mapName: string;
  createdAt: string;
  snapshotPolicy: 'FROZEN_AT_MISSION_START' | 'PREVIEW' | string;
  navigationDefaults: { maxLinearVelocity: number; maxAngularVelocity: number };
  geometry: { footprintRadius: number; localizationTolerance: number };
  policies: RoutePolicy[];
  steps: RouteStepPlan[];
  targets: RouteTarget[];
  segments: RouteSegment[];
  warnings: RouteIssue[];
}

export interface RouteTargetProgress { seq: number; status: RouteTargetStatus; source: RouteEvidenceSource }

export interface RouteStepProgress {
  missionStepId: number;
  workflowStepId: number;
  action: string;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  stepIndex?: number | null;
  endpointId?: number | null;
  endpointZoneId?: number | null;
}

export interface MissionEndpointTracking {
  missionId: number;
  currentStepIndex: number | null;
  currentEndpointId: number | null;
  lastCompletedEndpointId: number | null;
  currentZoneId: number | null;
  currentZoneName: string | null;
  confirmedAt: string | null;
  zoneHistory: Array<{
    stepIndex: number;
    endpointId: number | null;
    endpointZoneId: number | null;
    zoneName: string | null;
    confirmedAt: string;
  }>;
}

export interface RoutePose { frameId: string; x: number; y: number; yaw: number; ageMs: number | null }

export interface RouteLive {
  currentZone?: RobotCurrentZone | null;
  pose: RoutePose;
  navigationPlan: { frameId: string; ageMs: number; points: { x: number; y: number }[] } | null;
  lastSeenAt: string;
  activePolicyIds: string[];
  effectiveMaxLinearVelocity: number;
  effectiveMaxAngularVelocity: number;
  velocityReported: boolean;
}

export interface MissionRouteView {
  missionId: number;
  missionStatus: string;
  plan: RoutePlan | null;
  progress: {
    currentTargetSeq: number | null;
    steps: RouteStepProgress[];
    targets: RouteTargetProgress[];
    endpointTracking?: MissionEndpointTracking | null;
  } | null;
  live: RouteLive | null;
  observedTrajectory: { sampleIntervalSeconds: number; points: number[][] };
}

export interface WorkflowRoutePreview {
  workflowId: number;
  valid: boolean;
  plan: RoutePlan | null;
  issues: RouteIssue[];
}

export const routePlanApi = {
  async missionRoute(missionId: number, signal?: AbortSignal): Promise<MissionRouteView> {
    const response = await authApi.authFetch(`/api/missions/${missionId}/route-plan`, { signal });
    if (!response.ok) throw await readApiError(response, 'Không thể tải lộ trình nhiệm vụ.');
    return (await response.json()).data as MissionRouteView;
  },

  async workflowPreview(houseId: number, workflowId: number, signal?: AbortSignal): Promise<WorkflowRoutePreview> {
    const response = await authApi.authFetch(`/api/houses/${houseId}/workflows/${workflowId}/route-preview`, { signal });
    if (!response.ok) throw await readApiError(response, 'Không thể xem trước lộ trình.');
    return (await response.json()).data as WorkflowRoutePreview;
  },
};
