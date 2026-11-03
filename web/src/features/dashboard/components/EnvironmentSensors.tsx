import React from 'react';
import { Droplets, Flame, Thermometer, Wind } from 'lucide-react';
import { EnvironmentMeasurement, MeasurementView, measurementFreshness } from '../environmentMeasurements';

export function EnvironmentSensorCards({ measurement, vi, compact = false }: {
  measurement: EnvironmentMeasurement | null; vi: boolean; compact?: boolean;
}) {
  const cards = [
    { key: 'temperature', title: vi ? 'Nhiệt độ' : 'Temperature', unit: '°C', Icon: Thermometer, color: 'text-amber-600 bg-amber-50 border-amber-100' },
    { key: 'smoke', title: vi ? 'Khói (MQ-2)' : 'Smoke (MQ-2)', unit: 'ADC raw', Icon: Flame, color: 'text-orange-600 bg-orange-50 border-orange-100' },
    { key: 'humidity', title: vi ? 'Độ ẩm' : 'Humidity', unit: '%', Icon: Droplets, color: 'text-indigo-600 bg-indigo-50 border-indigo-100' },
    { key: 'air_quality_raw', title: vi ? 'Không khí (MQ-135)' : 'Air quality (MQ-135)', unit: 'ADC raw', Icon: Wind, color: 'text-sky-600 bg-sky-50 border-sky-100' },
  ] as const;
  return <>{cards.map(({ key, title, unit, Icon, color }) => (
    <div key={key} data-testid={`${compact ? 'summary' : 'sensor'}-${key}`}
      className={`${compact ? 'p-3 rounded-xl' : 'p-4 rounded-2xl shadow-2xs hover:shadow-md transition-all duration-200'} bg-white border border-slate-200/90 flex flex-col justify-between`}>
      <div className="flex items-center justify-between gap-2">
        <div className={`${compact ? 'w-7 h-7' : 'w-9 h-9'} rounded-xl border flex items-center justify-center shrink-0 ${color}`}>
          <Icon className="w-4 h-4" />
        </div>
        <span className="text-[10px] text-slate-400">Workflow</span>
      </div>
      <div className="mt-3">
        <div className="text-xs font-semibold text-slate-500">{title}</div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 font-mono">
          <span className={`${compact ? 'text-base' : 'text-2xl'} font-black text-slate-900 tracking-tight`} data-testid={`value-${key}`}>
            {measurement?.[key] ?? '—'}
          </span>
          <span className="text-xs font-bold text-slate-400">{unit}</span>
        </div>
      </div>
      {!compact && <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-400">
        {vi ? 'Giá trị cực đại trong lần đo' : 'Maximum within the measurement'}
      </div>}
    </div>
  ))}</>;
}

export function EnvironmentMeasurementStatus({ view, now, vi, refresh }: {
  view: MeasurementView; now: number; vi: boolean; refresh: () => void;
}) {
  const { measurement, phase } = view;
  const freshness = measurementFreshness(measurement?.completedAt ?? null, now);
  const messages = {
    idle: vi ? 'Chưa chọn House/Robot.' : 'Select a House and Robot.',
    loading: vi ? 'Đang tải lần đo Workflow…' : 'Loading Workflow measurements…',
    ready: '',
    empty: vi ? 'Chưa có lần đo thành công' : 'No successful measurement yet',
    unauthorized: vi ? 'Phiên đăng nhập hết hạn (401). Vui lòng đăng nhập lại.' : 'Session expired (401). Please sign in again.',
    forbidden: vi ? 'Bạn không có quyền xem lịch sử đo của Nhà này (403).' : 'You cannot view this House’s measurement history (403).',
    incomplete: vi ? 'Không thể kiểm tra hết lịch sử đo. Chưa xác minh kết quả mới nhất.' : 'History search is incomplete. The latest measurement could not be verified.',
    error: vi ? 'Không tải được lịch sử đo. Vui lòng thử lại.' : 'Could not load measurement history. Please retry.',
  };
  const failed = ['unauthorized', 'forbidden', 'incomplete', 'error'].includes(phase);
  return <div data-testid="dashboard-environment-status" data-phase={phase} data-freshness={freshness}
    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
    <div role={failed ? 'alert' : 'status'} className="space-y-1 text-slate-600">
      <p className="font-semibold">{vi ? 'Lần đo Workflow gần nhất' : 'Latest Workflow measurement'}</p>
      {messages[phase] && <p>{messages[phase]}</p>}
      {measurement && <>
        {failed && <p>{vi ? 'Đang hiển thị kết quả đã tải trước đó.' : 'Showing the previously loaded measurement.'}</p>}
        <p>
          {vi ? 'Backend ghi nhận: ' : 'Recorded by Backend: '}
          {measurement.completedAt ? <time dateTime={measurement.completedAt}>{new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-GB', {
            dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh',
          }).format(new Date(measurement.completedAt))} (UTC+7)</time> : '—'}
          {' · '}Mission #{measurement.missionId ?? '—'} · Step #{measurement.stepId ?? '—'}
        </p>
        <p className={freshness === 'stale' ? 'font-semibold text-amber-700' : 'text-slate-500'}>
          {freshness === 'stale' ? (vi ? 'Dữ liệu cũ (>60 giây)' : 'Stale data (>60 seconds)')
            : freshness === 'fresh' ? (vi ? 'Đo gần đây (≤60 giây)' : 'Recent measurement (≤60 seconds)')
            : (vi ? 'Chưa xác định độ mới của dữ liệu' : 'Data freshness unavailable')}
        </p>
      </>}
    </div>
    <button type="button" onClick={refresh} disabled={view.refreshing || phase === 'idle'}
      className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50">
      {view.refreshing ? (vi ? 'Đang tải…' : 'Loading…') : (vi ? 'Làm mới số đo' : 'Refresh measurements')}
    </button>
  </div>;
}
