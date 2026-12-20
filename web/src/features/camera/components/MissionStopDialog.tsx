import React from 'react';
import { createPortal } from 'react-dom';
import { Clock3, Loader2, LockKeyhole, Route, Square, UserRound, X } from 'lucide-react';
import { useModalFocus } from '../../../components/ui/useModalFocus';
import type { MissionView } from '../../../services/missionApi';
import { formatDateTime } from '../../../utils/dateTime';

const actionStyle = 'inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500 bg-amber-400 px-3.5 py-2 text-xs font-bold text-[#231903] shadow-sm hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:cursor-wait cursor-pointer';

function missionStatus(mission: MissionView, vi: boolean) {
  switch (mission.status) {
    case 'QUEUED': return vi ? 'Đang chờ' : 'Queued';
    case 'PAUSED': return vi ? 'Tạm dừng' : 'Paused';
    case 'RECONCILING': return vi ? 'Đang cập nhật' : 'Updating';
    case 'CANCEL_REQUESTED': return vi ? 'Đang chờ robot dừng…' : 'Waiting for robot to stop…';
    default: return vi ? 'Đang chạy' : 'Running';
  }
}

export function MissionStopRow({ mission, vi, show }: {
  mission: MissionView; vi: boolean; show: (mission: MissionView) => void;
}) {
  const waiting = mission.status === 'CANCEL_REQUESTED';
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      <div className="min-w-0 flex-[1_1_150px]" data-testid="teleop-state" role="status"
        data-control-status={waiting ? 'CANCELLATION_PENDING' : 'NEEDS_CANCELLATION_CONFIRMATION'}>
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-700">
          <Route size={14} aria-hidden />{missionStatus(mission, vi)}
        </div>
        <div className="mt-1 truncate text-xs font-semibold text-slate-800" title={mission.name}>{mission.name}</div>
      </div>
      {!waiting && (
        <button type="button" className={actionStyle} aria-haspopup="dialog" aria-keyshortcuts="Space"
          onClick={() => show(mission)} data-testid="camera-mission-stop">
          <Square className="h-3 w-3 fill-current" aria-hidden />
          {vi ? 'Hủy nhiệm vụ' : 'Cancel task'}
          <kbd className="rounded-md border border-black/15 bg-black/5 px-1.5 py-0.5 font-sans text-[10px] font-bold uppercase">Space</kbd>
        </button>
      )}
      <div role="status" className="mt-1 flex w-full items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-3.5">
        <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden />
        <div>
          <p className="text-sm font-bold text-slate-900">
            {vi ? 'Tạm khóa điều khiển bằng tay' : 'Manual driving is temporarily locked'}
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-600">
            {waiting
              ? (vi ? 'Bạn có thể lái lại khi robot xác nhận đã dừng và không còn nhiệm vụ nào.' : 'You can drive again once the robot has stopped and has no other tasks.')
              : (vi ? 'Robot đang có nhiệm vụ. Để lái bằng tay, hãy chờ nhiệm vụ kết thúc hoặc chọn “Hủy nhiệm vụ” và chờ robot dừng.' : 'The robot has a task. To drive manually, wait for it to finish or select “Cancel task” and wait for the robot to stop.')}
          </p>
        </div>
      </div>
    </div>
  );
}

interface Props {
  mission: MissionView;
  vi: boolean;
  busy: boolean;
  error: string;
  dismiss: () => void;
  confirm: () => void;
}

export function MissionStopDialog({ mission, vi, busy, error, dismiss, confirm }: Props) {
  const panel = useModalFocus(true, dismiss);
  const status = missionStatus(mission, vi);
  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/50 p-4"
      onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="teleop-handoff-title"
        aria-describedby="teleop-handoff-details" tabIndex={-1}
        className="max-h-[92dvh] w-full max-w-[440px] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl outline-none sm:p-6">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-800">
            <Square className="h-4 w-4 fill-current" aria-hidden />
          </span>
          <h2 id="teleop-handoff-title" className="flex-1 text-lg font-extrabold text-slate-900">
            {vi ? 'Hủy nhiệm vụ này?' : 'Cancel this task?'}
          </h2>
          <button type="button" onClick={dismiss} disabled={busy} aria-label={vi ? 'Đóng' : 'Close'}
            className="rounded-full p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"><X size={18} /></button>
        </div>
        <div id="teleop-handoff-details">
          <div className="my-4 space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            <div className="flex items-start gap-2">
              <Route size={17} className="mt-0.5 shrink-0 text-blue-600" />
              <strong className="min-w-0 flex-1 text-sm text-slate-900 [overflow-wrap:anywhere]">{mission.name}</strong>
              <span className="rounded-full bg-blue-100 px-2 py-1 text-[11px] font-bold text-blue-800">{status}</span>
            </div>
            {(mission.startedAt || mission.createdAt) && (
              <div className="flex items-center gap-2"><Clock3 size={15} className="shrink-0" />
                {mission.startedAt ? (vi ? 'Bắt đầu lúc' : 'Started') : (vi ? 'Tạo lúc' : 'Created')} {formatDateTime(mission.startedAt || mission.createdAt, vi)}
              </div>
            )}
            {mission.requestedByName && (
              <div className="flex items-center gap-2 [overflow-wrap:anywhere]"><UserRound size={15} className="shrink-0" />
                {vi ? 'Người yêu cầu' : 'Requested by'} · {mission.requestedByName}
              </div>
            )}
          </div>
          <p className="text-sm leading-relaxed text-slate-600">{vi
            ? 'Robot sẽ bỏ qua các bước còn lại. Hãy chờ robot xác nhận đã dừng trước khi điều khiển bằng tay.'
            : 'The robot will skip the remaining steps. You can drive it once it confirms it has stopped.'}</p>
        </div>
        {error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" disabled={busy} onClick={dismiss}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer">
            {vi ? 'Giữ nhiệm vụ' : 'Keep task'}
          </button>
          <button type="button" disabled={busy} onClick={confirm} aria-busy={busy}
            className={actionStyle + ' min-h-10 text-sm'}>
            {busy && <Loader2 size={16} className="animate-spin" />}
            <span aria-live="polite">{busy ? (vi ? 'Đang yêu cầu hủy…' : 'Cancelling…') : (vi ? 'Xác nhận hủy' : 'Confirm cancellation')}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
