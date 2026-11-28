import React from 'react';
import { AlertTriangle, Shield, MapPin } from 'lucide-react';
import {
  emergencyPhaseLabel,
  MissionEmergencyState,
  patrolCheckpointProgress,
  ParsedMissionEmergency,
} from './emergencyState';

interface Props {
  vi: boolean;
  parsed: ParsedMissionEmergency;
  missionStatus?: string;
  compact?: boolean;
  resolvePending?: boolean;
}

export const EmergencyStatusPanel: React.FC<Props> = ({
  vi,
  parsed,
  missionStatus,
  compact = false,
  resolvePending = false,
}) => {
  const em = parsed.emergency;
  if (!em || !parsed.active) return null;

  const phaseLabel = emergencyPhaseLabel(em.phase, vi);
  const checkpoint = patrolCheckpointProgress(em.checkpoint);
  const safeLabel = formatSafePoint(em, vi);
  const blockReason = em.resumeBlockReason?.trim();

  return (
    <div
      className={`rounded-xl border border-rose-200 bg-rose-50/90 text-rose-950 ${
        compact ? 'px-3 py-2.5' : 'px-3.5 py-3'
      }`}
      data-testid="emergency-status-panel"
    >
      <div className="flex items-start gap-2">
        <div className="mt-0.5 rounded-lg bg-rose-100 p-1.5 text-rose-700">
          <AlertTriangle className="h-4 w-4" aria-hidden />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-rose-800">
              {vi ? 'Khẩn cấp PCCC' : 'Fire emergency'}
            </span>
            {missionStatus === 'PAUSED' && (
              <span className="rounded-md bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200">
                {vi ? 'Dừng do cháy (không phải tạm dừng thủ công)' : 'Fire pause (not manual pause)'}
              </span>
            )}
          </div>
          <p className={`font-semibold text-rose-900 ${compact ? 'text-xs' : 'text-sm'}`}>{phaseLabel}</p>
          {!compact && (
            <p className="text-[11px] leading-5 text-rose-800/90">
              {vi
                ? 'Robot đang khóa điều khiển thường. Chỉ E-Stop hoặc hủy nhiệm vụ khi được phép; tiến độ tuần tra được giữ.'
                : 'Normal controls are locked. Use E-Stop or cancel only when appropriate; patrol progress is preserved.'}
            </p>
          )}
          <dl className={`grid gap-2 ${compact ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3'} text-[11px]`}>
            {checkpoint && (
              <div className="rounded-lg bg-white/70 px-2 py-1.5 ring-1 ring-rose-100">
                <dt className="font-bold text-rose-700/80">{vi ? 'Tiến độ giữ' : 'Progress held'}</dt>
                <dd className="mt-0.5 font-mono font-bold text-rose-900">{checkpoint.label}</dd>
              </div>
            )}
            {safeLabel && (
              <div className="rounded-lg bg-white/70 px-2 py-1.5 ring-1 ring-rose-100">
                <dt className="flex items-center gap-1 font-bold text-rose-700/80">
                  <MapPin className="h-3 w-3" />
                  {vi ? 'Điểm trú' : 'Safe point'}
                </dt>
                <dd className="mt-0.5 font-semibold text-rose-900">{safeLabel}</dd>
              </div>
            )}
            {typeof em.alertId === 'number' && (
              <div className="rounded-lg bg-white/70 px-2 py-1.5 ring-1 ring-rose-100">
                <dt className="font-bold text-rose-700/80">{vi ? 'Cảnh báo' : 'Alert'}</dt>
                <dd className="mt-0.5 font-mono font-semibold text-rose-900">#{em.alertId}</dd>
              </div>
            )}
          </dl>
          {blockReason && (
            <p className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-900">
              <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                <strong>{vi ? 'Lý do chặn khôi phục:' : 'Resume blocked:'}</strong> {blockReason}
              </span>
            </p>
          )}
          {resolvePending && (
            <p className="text-[11px] font-medium text-rose-800 animate-pulse">
              {vi
                ? 'Đã gửi xác nhận xử lý — đang chờ robot/nhiệm vụ cập nhật qua realtime…'
                : 'Resolve submitted — waiting for robot/mission realtime update…'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

function formatSafePoint(em: MissionEmergencyState, vi: boolean): string | null {
  if (em.selectedSafeEndpointName) return em.selectedSafeEndpointName;
  if (em.selectedSafeEndpointKey) return em.selectedSafeEndpointKey;
  if (typeof em.selectedSafeEndpointId === 'number') {
    return vi ? `Điểm #${em.selectedSafeEndpointId}` : `Point #${em.selectedSafeEndpointId}`;
  }
  return null;
}