import React, { useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  Check,
  ChevronRight,
  CircleStop,
  LoaderCircle,
  MapPin,
  Route,
  ScanSearch,
  Volume2,
  X,
} from 'lucide-react';
import { ShimmerBlock } from '../../../components/ui/SkeletonShimmer';
import type { MissionView } from '../../../services/missionApi';
import { actionName, sameActivity, type Place } from './assistantGuide';
import type { Guide } from './useAssistantGuide';

const button =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const ghost = button + ' bg-white text-slate-700 border-slate-200 hover:bg-slate-50';
const primary = button + ' bg-purple-600 hover:bg-purple-700 text-white border-transparent';
const danger = button + ' bg-rose-600 hover:bg-rose-700 text-white border-transparent';

function statusOf(m: MissionView, vi: boolean) {
  switch (m.status) {
    case 'RUNNING':
      return vi ? 'Đang thực hiện' : 'In progress';
    case 'QUEUED':
      return vi ? 'Đang chờ bắt đầu' : 'Waiting to start';
    case 'PAUSED':
      return vi ? 'Đã tạm dừng' : 'Paused';
    case 'CANCEL_REQUESTED':
      return vi ? 'Đang chờ dừng' : 'Waiting to stop';
    case 'CANCELLED':
      return vi ? 'Đã hủy' : 'Cancelled';
    case 'COMPLETED':
      return vi ? 'Đã hoàn thành' : 'Completed';
    case 'FAILED':
      return vi ? 'Chưa hoàn thành' : 'Could not finish';
    default:
      return vi ? 'Đang kiểm tra kết quả' : 'Checking result';
  }
}

export function RobotIndicator({ guide: g }: { guide: Guide }) {
  const { vi } = g;
  if (!g.hasLoadedOnce || (g.robot && !g.activity && !g.loadError))
    return <ShimmerBlock className="h-6 w-24 rounded-xl" />;
  if (g.robots.length > 1)
    return (
      <select
        aria-label={vi ? 'Chọn robot' : 'Choose robot'}
        disabled={g.locked}
        value={g.robot?.robotId ?? ''}
        onChange={(e) => g.select(Number(e.target.value))}
        className="max-w-40 rounded-xl border border-slate-200 bg-white p-2 text-xs"
      >
        <option value="" disabled>
          {vi ? 'Chọn robot' : 'Choose robot'}
        </option>
        {g.robots.map((r) => (
          <option key={r.robotId} value={r.robotId}>
            {r.robotName}
          </option>
        ))}
      </select>
    );
  return (
    <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
      <span className={'h-2 w-2 rounded-full ' + (g.connected ? 'bg-emerald-500' : 'bg-slate-400')} />
      {g.loadError
        ? vi
          ? 'Chưa rõ trạng thái'
          : 'Status unavailable'
        : !g.robot
          ? vi
            ? 'Chưa có robot'
            : 'No robot'
          : !g.connected
            ? vi
              ? 'Ngoại tuyến'
              : 'Offline'
            : g.activity?.busy
              ? vi
                ? 'Đang có nhiệm vụ'
                : 'Busy'
              : vi
                ? 'Sẵn sàng'
                : 'Ready'}
    </span>
  );
}

export function GuideActions({ guide: g, speaker }: { guide: Guide; speaker: () => void }) {
  const { vi } = g;
  return (
    <div className="mb-2 flex flex-wrap gap-2">
      {(
        [
          ['patrol', Route, vi ? 'Tuần tra khu vực' : 'Patrol an area'],
          ['go', MapPin, vi ? 'Đi đến vị trí' : 'Go to a place'],
          ['dock', BatteryCharging, vi ? 'Về trạm sạc' : 'Return to dock'],
          ['inspect', ScanSearch, vi ? 'Kiểm tra' : 'Inspect'],
          ['speaker', Volume2, vi ? 'Nói qua loa' : 'Speak on robot'],
        ] as const
      ).map(([id, Icon, label]) => (
        <button
          key={id}
          type="button"
          className={ghost + ' hover:text-purple-700 hover:border-purple-300'}
          disabled={g.locked || !g.hasLoadedOnce || !!g.review}
          onClick={() => (id === 'speaker' ? speaker() : g.ask(label, 'TEXT', id))}
        >
          <Icon size={15} className="text-purple-600" />
          {label}
        </button>
      ))}
    </div>
  );
}

function MissionSummary({ mission: m, vi }: { mission: MissionView; vi: boolean }) {
  const start = m.startedAt && new Date(m.startedAt);
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-xs font-semibold text-purple-700">{statusOf(m, vi)}</p>
      <p className="text-sm font-semibold break-words text-slate-900">{m.name}</p>
      {(start || m.requestedByName) && (
        <p className="text-xs text-slate-500">
          {[
            m.requestedByName,
            start &&
              Number.isFinite(start.getTime()) &&
              (vi ? 'Bắt đầu lúc ' : 'Started at ') +
                start.toLocaleTimeString(vi ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit' }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
    </div>
  );
}

function Picker({ guide: g }: { guide: Guide }) {
  const { vi, picker } = g;
  const [expanded, expand] = useState(false);
  const [multiple, setMultiple] = useState(false);
  const [selected, setSelected] = useState<Place[]>([]);
  if (!picker) return null;
  const { action, all, items } = picker;
  const groups = new Map<string, Place[]>();
  for (const place of expanded ? all : items) {
    const label = place.group || '';
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(place);
  }
  const toggle = (p: Place, checked: boolean) => {
    if (!multiple) return g.choose([p]);
    setSelected(checked ? selected.filter((x) => x.id !== p.id) : [...selected, p]);
  };
  return (
    <section className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
      <div className="flex items-center gap-3">
        <h3 className="flex-1 text-sm font-semibold text-slate-900">
          {action === 'patrol'
            ? vi
              ? 'Khu vực tuần tra'
              : 'Patrol areas'
            : vi
              ? 'Chọn điểm đến'
              : 'Choose a destination'}
        </h3>
        {action === 'patrol' && all.length > 1 && (
          <button
            type="button"
            className="text-xs text-purple-700 font-semibold"
            disabled={g.locked}
            onClick={() => {
              setMultiple(!multiple);
              setSelected([]);
            }}
          >
            {multiple
              ? vi
                ? 'Chọn một'
                : 'Select one'
              : vi
                ? 'Chọn nhiều khu vực'
                : 'Select multiple areas'}
          </button>
        )}
        <button
          type="button"
          className="p-1 text-slate-500"
          disabled={g.locked}
          onClick={g.clearPicker}
          aria-label={vi ? 'Đóng danh sách' : 'Close list'}
        >
          <X size={16} />
        </button>
      </div>
      <div className="max-h-60 overflow-y-auto space-y-2">
        {Array.from(groups, ([label, places]) => (
          <div key={label}>
            {label && <div className="mb-1.5 text-xs font-medium text-slate-500">{label}</div>}
            <div className="grid gap-2 sm:grid-cols-2">
              {places.map((p) => {
                const index = selected.findIndex((x) => x.id === p.id);
                const checked = index >= 0;
                const duplicate = all.some(
                  (other) => other.name === p.name && other.group === p.group && p.id !== other.id,
                );
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={multiple ? checked : undefined}
                    disabled={g.locked || (!checked && selected.length >= 12)}
                    onClick={() => toggle(p, checked)}
                    className={
                      (checked ? primary : ghost) + ' justify-start text-left py-2.5 hover:border-purple-300'
                    }
                  >
                    {checked ? (
                      <span>{index + 1}</span>
                    ) : (
                      <MapPin size={15} className="shrink-0 text-purple-600" />
                    )}
                    <span className="flex-1 break-words">
                      {p.name}
                      {duplicate ? ' · ' + p.key : ''}
                    </span>
                    {checked ? <Check size={15} /> : <ChevronRight size={15} />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {!expanded && all.length > items.length && (
        <button type="button" onClick={() => expand(true)} className="text-xs font-semibold text-purple-700">
          {vi ? 'Xem tất cả' : 'Show all'} ({all.length})
        </button>
      )}
      {multiple && (
        <div className="flex items-center gap-3 justify-between">
          <span className="text-xs text-slate-500">
            {vi ? 'Chọn theo thứ tự tuần tra, tối đa 12 khu vực.' : 'Select up to 12 areas in patrol order.'}
          </span>
          <button
            type="button"
            className={primary}
            disabled={!selected.length || g.locked}
            onClick={() => g.choose(selected)}
          >
            {vi ? 'Tiếp tục' : 'Continue'} ({selected.length})
          </button>
        </div>
      )}
    </section>
  );
}

function ReviewDialog({ guide: g }: { guide: Guide }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const { vi, review } = g;
  if (!review) return null;
  const plan = review.kind === 'start' ? review.plan : undefined;
  const old = review.kind === 'start' ? review.plan.replace : review.mission;
  const changed = !g.activity || !sameActivity(old, g.activity);
  const label = plan
    ? old
      ? vi
        ? 'Hủy và bắt đầu'
        : 'Cancel and start'
      : vi
        ? 'Bắt đầu'
        : 'Start'
    : vi
      ? 'Xác nhận hủy'
      : 'Cancel mission';
  return (
    <dialog
      ref={ref}
      aria-labelledby="guide-review-title"
      onCancel={(e) => {
        e.preventDefault();
        g.close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) g.close();
      }}
      className="fixed m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl text-slate-800 bg-white shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm"
    >
      <div className="space-y-4 p-6">
        <div className="flex items-center gap-3">
          {old ? (
            <CircleStop className="shrink-0 text-rose-600" />
          ) : (
            <Route className="shrink-0 text-purple-600" />
          )}
          <h2 id="guide-review-title" className="text-lg font-bold text-slate-900">
            {plan
              ? old
                ? vi
                  ? 'Đổi nhiệm vụ?'
                  : 'Switch missions?'
                : vi
                  ? 'Bắt đầu ngay?'
                  : 'Start now?'
              : vi
                ? 'Hủy nhiệm vụ hiện tại?'
                : 'Cancel current mission?'}
          </h2>
        </div>
        {old && (
          <div className="rounded-2xl bg-slate-50 p-4">
            <MissionSummary mission={old} vi={vi} />
          </div>
        )}
        {plan && (
          <div className="rounded-2xl border border-purple-100 bg-purple-50 p-4">
            <p className="font-semibold text-sm text-purple-700">{actionName(plan.action, vi)}</p>
            <ol className="space-y-1 mt-2 text-sm font-medium max-h-52 overflow-y-auto">
              {plan.places.map((p, i) => (
                <li key={p.id} className="break-words">
                  {plan.places.length > 1 && i + 1 + '. '}
                  {p.name}
                  {p.group && ' · ' + p.group}
                </li>
              ))}
            </ol>
          </div>
        )}
        {old && (
          <p className="text-sm text-slate-600">
            {plan
              ? vi
                ? 'Robot sẽ hủy nhiệm vụ hiện tại. Yêu cầu mới chỉ bắt đầu sau khi robot đã dừng.'
                : 'The new request will start only after the current mission has stopped.'
              : vi
                ? 'Robot sẽ dừng nhiệm vụ này. Nếu muốn thực hiện lại, bạn cần gửi yêu cầu mới.'
                : 'The robot will stop this mission. To run it again, send a new request.'}
          </p>
        )}
        {g.info && (
          <p role="status" className="text-sm text-slate-600">
            {g.info}
          </p>
        )}
        {(g.error || !g.connected || changed) && (
          <p role="alert" className="text-sm text-rose-700">
            {g.error ||
              (!g.connected
                ? vi
                  ? 'Chờ robot kết nối lại để tiếp tục.'
                  : 'Wait for the robot to reconnect.'
                : vi
                  ? 'Trạng thái đã thay đổi. Hãy kiểm tra lại nhiệm vụ.'
                  : 'The status changed. Review the mission again.')}
          </p>
        )}
        <div className="flex gap-2 justify-end">
          <button type="button" className={ghost} disabled={g.locked} onClick={g.close}>
            {old ? (vi ? 'Giữ nguyên' : 'Keep mission') : vi ? 'Quay lại' : 'Back'}
          </button>
          <button
            type="button"
            className={old ? danger : primary}
            disabled={g.locked || !g.connected || changed || !!g.error}
            onClick={g.confirm}
          >
            {g.locked && <LoaderCircle className="animate-spin" size={15} />}
            {g.locked ? (vi ? 'Đang xử lý…' : 'Working…') : label}
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function GuidePanel({ guide: g }: { guide: Guide }) {
  const { vi, active } = g;
  return (
    <>
      {g.loadError && (
        <p role="alert" className="text-xs text-slate-600">
          {vi ? 'Chưa cập nhật được trạng thái robot.' : 'Could not refresh robot status.'}
          <button className="ml-3 font-semibold text-purple-700" disabled={g.locked} onClick={g.refresh}>
            {vi ? 'Thử lại' : 'Retry'}
          </button>
        </p>
      )}
      {(active || g.finished) && (
        <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-purple-100 bg-white max-w-2xl p-4 shadow-sm">
          <div className="flex-1 min-w-36">
            <MissionSummary mission={(active || g.finished)!} vi={vi} />
          </div>
          {active && g.offered === active.id && (
            <button className={ghost} type="button" onClick={g.keep} disabled={g.locked}>
              {vi ? 'Tiếp tục nhiệm vụ' : 'Keep mission'}
            </button>
          )}
          {active && g.canCancel && g.connected && (
            <button
              className={ghost + ' text-rose-700'}
              type="button"
              disabled={g.locked}
              onClick={() => g.open({ kind: 'stop', mission: active })}
            >
              <CircleStop size={16} />
              {vi ? 'Hủy nhiệm vụ' : 'Cancel mission'}
            </button>
          )}
        </section>
      )}
      {g.picker && <Picker guide={g} />}
      {!g.review && (g.info || g.error) && (
        <p role="status" className="text-sm text-slate-600">
          {g.error || g.info}
        </p>
      )}
      {g.review && <ReviewDialog guide={g} />}
    </>
  );
}
