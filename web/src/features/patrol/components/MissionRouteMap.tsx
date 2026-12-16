import React, { useEffect, useMemo, useState } from 'react';
import { mappingApi, type MapView } from '../../../services/mappingApi';
import type { MissionRouteView, RouteIssue, RoutePlan, RoutePolicy, RouteTarget } from '../../../services/routePlanApi';
import { isRotatedMap } from '../../mapping/mapGeometry';
import {
  enforcementLabel, evidenceLabel, routeActionLabel, routeFrame, RULE_COLORS, ruleLabel, ruleTypeLabel, stepSummaries, svgPoints, TARGET_STATUS_COLORS,
  targetLabel, targetStatuses, targetStatusLabel, toSvg, uniqueIssues,
} from '../routePlanView';
import { stepStatusLabel } from '../missionLabels';

interface Props {
  plan: RoutePlan;
  /** Mission monitoring data; omitted for a Workflow preview. */
  view?: MissionRouteView | null;
  /** Blocking issues (preview only). */
  issues?: RouteIssue[];
  vi: boolean;
}

/** Loads map metadata and image for the plan's map; failures leave the drawing without background. */
function useMapBackground(mapId: number) {
  const [map, setMap] = useState<MapView | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let url: string | null = null;
    setMap(null); setImageUrl(null); setError(null);
    mappingApi.getMapById(mapId)
      .then(async view => {
        if (!alive) return;
        setMap(view);
        if (isRotatedMap(view)) return;
        url = await mappingApi.getMapImageBlobUrl(mapId);
        if (alive) setImageUrl(url); else URL.revokeObjectURL(url);
      })
      .catch(cause => { if (alive) setError(cause instanceof Error ? cause.message : String(cause)); });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [mapId]);
  return { map, imageUrl, error };
}

export const MissionRouteMap: React.FC<Props> = ({ plan, view, issues, vi }) => {
  const { map, imageUrl, error } = useMapBackground(plan.mapId);
  const live = view?.live ?? null;
  const trajectory = view?.observedTrajectory?.points ?? [];
  const navPlan = live?.navigationPlan?.points.map(p => [p.x, p.y]) ?? [];
  const usableMap = map && !isRotatedMap(map) ? map : null;
  const frame = useMemo(
    () => routeFrame(plan, usableMap, [...trajectory, ...navPlan, ...(live ? [[live.pose.x, live.pose.y]] : [])]),
    [plan, usableMap, trajectory, navPlan, live],
  );
  const statuses = useMemo(() => targetStatuses(view, plan), [view, plan]);
  const summaries = useMemo(() => stepSummaries(plan, view), [plan, view]);
  const policyById = useMemo(() => new Map<string, RoutePolicy>(plan.policies.map(p => [p.policyId, p])), [plan]);
  const activePolicies = new Set(live?.activePolicyIds ?? []);
  const targetBySeq = new Map<number, RouteTarget>(plan.targets.map(t => [t.seq, t]));
  const unit = Math.max(frame.width, frame.height) / 60;
  const allIssues = uniqueIssues(issues);
  const warnings = uniqueIssues(plan.warnings);
  const frozen = plan.snapshotPolicy === 'FROZEN_AT_MISSION_START';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <span className="font-semibold text-slate-800">
          {vi ? 'Kế hoạch lộ trình' : 'Route plan'} · {plan.mapName} · {plan.targets.length} {vi ? 'điểm' : 'targets'}
        </span>
        <span className={`rounded-md px-2 py-0.5 font-semibold ${frozen ? 'bg-slate-100 text-slate-700' : 'bg-sky-50 text-sky-700'}`}>
          {frozen
            ? (vi ? 'Đã chốt khi bắt đầu' : `Frozen at start (v${plan.planVersion})`)
            : (vi ? 'Xem trước theo dữ liệu hiện tại' : 'Preview from current data')}
        </span>
      </div>

      {allIssues.length > 0 && (
        <ul className="space-y-1 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[11px] text-rose-800">
          <li className="font-bold">{vi ? 'Nhiệm vụ sẽ không thể bắt đầu do các lỗi sau:' : 'The Mission will be refused at start:'}</li>
          {allIssues.map(issue => <li key={`${issue.code}|${issue.message}`}>{!vi && <><span className="font-mono">{issue.code}</span> — </>}{issue.message}</li>)}
        </ul>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
        <svg
          role="img"
          aria-label={vi ? 'Bản đồ lộ trình nhiệm vụ' : 'Mission route map'}
          viewBox={`0 0 ${frame.width.toFixed(3)} ${frame.height.toFixed(3)}`}
          className="block h-auto max-h-[460px] w-full"
          preserveAspectRatio="xMidYMid meet"
        >
          {imageUrl && frame.fromMap && (
            <image href={imageUrl} x={0} y={0} width={frame.width} height={frame.height} preserveAspectRatio="none" style={{ imageRendering: 'pixelated' }} />
          )}
          {plan.policies.map(policy => {
            const color = RULE_COLORS[policy.ruleType] ?? '#475569';
            const active = activePolicies.has(policy.policyId);
            return (
              <g key={policy.policyId}>
                <polygon points={svgPoints(frame, policy.polygon)} fill={color} fillOpacity={active ? 0.32 : 0.14}
                  stroke={color} strokeWidth={active ? 3 : 1.5} vectorEffect="non-scaling-stroke" />
                {policy.enforcedPolygon && policy.enforcement === 'ROBOT_SPEED_ZONE' && (
                  <polygon points={svgPoints(frame, policy.enforcedPolygon)} fill="none" stroke={color} strokeWidth={1}
                    strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
                )}
              </g>
            );
          })}
          {trajectory.length > 1 && (
            <polyline points={svgPoints(frame, trajectory)} fill="none" stroke="#334155" strokeWidth={2} strokeOpacity={0.7} vectorEffect="non-scaling-stroke" />
          )}
          {plan.segments.filter(s => s.fromSeq != null).map(segment => {
            const from = targetBySeq.get(segment.fromSeq!), to = targetBySeq.get(segment.toSeq);
            if (!from || !to) return null;
            const a = toSvg(frame, from.x, from.y), b = toSvg(frame, to.x, to.y);
            const crossesKeepOut = segment.crossesPolicyIds.some(id => policyById.get(id)?.ruleType === 'KEEP_OUT');
            return <line key={`${segment.fromSeq}-${segment.toSeq}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={crossesKeepOut ? RULE_COLORS.KEEP_OUT : '#0369A1'} strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />;
          })}
          {navPlan.length > 1 && (
            <polyline points={svgPoints(frame, navPlan)} fill="none" stroke="#0EA5E9" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
          )}
          {plan.targets.map(target => {
            const p = toSvg(frame, target.x, target.y);
            const status = statuses.get(target.seq)?.status ?? 'PLANNED';
            return (
              <g key={target.seq}>
                <circle cx={p.x} cy={p.y} r={unit * (status === 'ACTIVE' ? 1.25 : 0.9)} fill={TARGET_STATUS_COLORS[status]}
                  fillOpacity={target.conditional ? 0.55 : 0.95} stroke="#fff" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                <text x={p.x} y={p.y + unit * 0.35} fontSize={unit} textAnchor="middle" fill="#fff" fontWeight={700}>{target.seq}</text>
              </g>
            );
          })}
          {live && (() => {
            const p = toSvg(frame, live.pose.x, live.pose.y);
            const deg = -live.pose.yaw * 180 / Math.PI;
            return (
              <g transform={`translate(${p.x} ${p.y}) rotate(${deg})`}>
                <circle r={unit * 1.1} fill="#0F172A" fillOpacity={0.85} />
                <polygon points={`${unit * 1.6},0 ${-unit * 0.6},${unit * 0.8} ${-unit * 0.6},${-unit * 0.8}`} fill="#FACC15" />
              </g>
            );
          })()}
        </svg>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-600">
        <span><span className="mr-1 inline-block h-2 w-4 align-middle" style={{ borderTop: '2px dashed #0369A1' }} />{vi ? 'Thứ tự dự kiến (đường nối thẳng)' : 'Planned order (straight lines)'}</span>
        <span><span className="mr-1 inline-block h-0.5 w-4 bg-sky-500 align-middle" />{vi ? 'Đường đi hiện tại của Robot' : 'Current robot path'}</span>
        <span><span className="mr-1 inline-block h-0.5 w-4 bg-slate-700 align-middle" />{vi ? 'Vị trí đã ghi nhận' : 'Recorded positions'}</span>
        {Object.entries(RULE_COLORS).map(([rule, color]) => (
          <span key={rule}><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: color, opacity: 0.6 }} />{ruleTypeLabel(rule, vi)}</span>
        ))}
      </div>

      {!frame.fromMap && (
        <p className="text-[11px] text-amber-700">
          {error
            ? (vi ? `Không tải được bản đồ (${error}); chỉ vẽ hình học của kế hoạch.` : `Map could not be loaded (${error}); drawing plan geometry only.`)
            : map && isRotatedMap(map)
              ? (vi ? 'Bản đồ có góc xoay nên không vẽ ảnh nền.' : 'Rotated map: background not drawn.')
              : (vi ? 'Đang tải bản đồ…' : 'Loading map…')}
        </p>
      )}
      {view && trajectory.length > 0 && (
        <p className="text-[10px] text-slate-500">
          {vi
            ? `Vị trí đã ghi nhận là mẫu thưa (khoảng ${view.observedTrajectory.sampleIntervalSeconds} giây/mẫu), không phải toàn bộ quỹ đạo.`
            : `Recorded positions are sparse samples (about every ${view.observedTrajectory.sampleIntervalSeconds}s), not the full trajectory.`}
        </p>
      )}

      {live && (
        <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3 text-[11px] text-sky-900">
          <p className="font-semibold">
            {vi ? 'Robot' : 'Robot'}: ({live.pose.x.toFixed(2)}, {live.pose.y.toFixed(2)}) · {vi ? 'giới hạn hiện tại' : 'current limit'} ≤ {live.effectiveMaxLinearVelocity.toFixed(2)} m/s{!vi ? `, ≤ ${live.effectiveMaxAngularVelocity.toFixed(2)} rad/s` : ''}
          </p>
          <p className="mt-0.5">
            {vi ? 'Khu vực' : 'Area'}: {live.currentZone?.zoneName ?? (vi ? 'Chưa xác định' : 'Unknown')}
          </p>
          <p className="mt-0.5">
            {live.activePolicyIds.length
              ? `${vi ? 'Đang trong' : 'Inside'}: ${live.activePolicyIds.map(id => { const p = policyById.get(id); return p ? `${p.zoneName || p.zoneKey} (${ruleLabel(p, vi)})` : id; }).join('; ')}`
              : (vi ? 'Không nằm trong khu vực có giới hạn.' : 'Not inside a rule zone.')}
          </p>
          {!live.velocityReported && (
            <p className="mt-0.5 text-sky-700">{vi ? 'Robot chưa gửi vận tốc thực tế; giới hạn trên được suy ra từ kế hoạch và vị trí.' : 'The robot does not report velocity; the limit above is derived from the plan and position.'}</p>
          )}
        </div>
      )}

      <ol className="space-y-2">
        {summaries.map(step => (
          <li key={step.workflowStepId} className="rounded-xl border border-slate-200 bg-white p-2.5 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">
                {step.name} <span className={vi ? 'font-normal text-slate-500' : 'font-mono text-slate-500'}>· {routeActionLabel(step.action, vi)}{!vi && step.zoneKey ? ` · ${step.zoneKey}` : ''}</span>
                {step.conditional && <span className="ml-1 rounded bg-amber-100 px-1 text-amber-800">{vi ? 'có thể bỏ qua theo điều kiện' : 'conditional step'}</span>}
                {step.returnToStart && <span className="ml-1 rounded bg-slate-100 px-1 text-slate-700">{vi ? 'quay lại điểm đầu' : 'returns to start'}</span>}
              </span>
              <span className="text-slate-600">{view ? `${step.reached}/${step.targets.length} ${vi ? 'điểm đã tới' : 'reached'}` : `${step.targets.length} ${vi ? 'điểm' : 'targets'}`}{step.status ? ` · ${stepStatusLabel(step.status, vi)}` : ''}</span>
            </div>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {step.targets.map(target => {
                const s = statuses.get(target.seq);
                const status = s?.status ?? 'PLANNED';
                return (
                  <li key={target.seq} className="rounded-md border px-1.5 py-0.5" style={{ borderColor: TARGET_STATUS_COLORS[status], color: TARGET_STATUS_COLORS[status] }}
                    title={s?.source ? `${targetStatusLabel(status, vi)} — ${evidenceLabel(s.source, vi)}` : targetStatusLabel(status, vi)}>
                    {target.seq}. {targetLabel(target, vi)}
                    {view && <span className="ml-1 text-slate-500">· {targetStatusLabel(status, vi)}</span>}
                    {target.policyIds.length > 0 && <span className="ml-1 text-slate-500">· {target.policyIds.map(id => { const rt = policyById.get(id)?.ruleType; return rt ? ruleTypeLabel(rt, vi) : id; }).join(', ')}</span>}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>

      {plan.policies.length > 0 && (
        <ul className="space-y-1 text-[11px] text-slate-700">
          {plan.policies.map(policy => (
            <li key={policy.policyId}>
              <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: RULE_COLORS[policy.ruleType] }} />
              <span className="font-semibold">{policy.zoneName || policy.zoneKey}</span>: {ruleLabel(policy, vi)} — {enforcementLabel(policy.enforcement, vi)}
            </li>
          ))}
        </ul>
      )}

      {warnings.length > 0 && (
        <ul className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
          <li className="font-bold">{vi ? 'Lưu ý về lộ trình' : 'Route notes'}</li>
          {warnings.map(issue => <li key={`${issue.code}|${issue.message}`}>{!vi && <><span className="font-mono">{issue.code}</span> — </>}{issue.message}</li>)}
        </ul>
      )}
    </div>
  );
};
