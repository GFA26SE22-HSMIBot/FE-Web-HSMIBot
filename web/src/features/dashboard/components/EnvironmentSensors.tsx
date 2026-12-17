import React from 'react';
import { Droplets, Flame, Thermometer, Wind } from 'lucide-react';
import { parseBackendDate } from '../../../utils/dateTime';
import { EnvironmentMeasurement, MeasurementView, measurementFreshness } from '../environmentMeasurements';
import {
  hasLiveReading, LiveEnvironmentView, LiveSensorKey,
  SENSOR_DESCRIPTORS, SensorStatus, STALE_THRESHOLD_MS, unitLabel,
} from '../liveEnvironment';

const SENSOR_ICONS: Record<LiveSensorKey, typeof Thermometer> = {
  temperatureC: Thermometer, mq2RawAdc: Flame, humidityPct: Droplets, mq135RawAdc: Wind,
};
const SENSOR_COLORS: Record<LiveSensorKey, string> = {
  temperatureC: 'text-amber-600 bg-amber-50 border-amber-100',
  mq2RawAdc: 'text-orange-600 bg-orange-50 border-orange-100',
  humidityPct: 'text-indigo-600 bg-indigo-50 border-indigo-100',
  mq135RawAdc: 'text-sky-600 bg-sky-50 border-sky-100',
};
const ORDER: LiveSensorKey[] = ['temperatureC', 'mq2RawAdc', 'humidityPct', 'mq135RawAdc'];

const STATUS_STYLE: Record<SensorStatus, string> = {
  LIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  STALE: 'bg-amber-50 text-amber-800 border-amber-200',
  UNAVAILABLE: 'bg-slate-100 text-slate-600 border-slate-200',
};
const STATUS_TEXT: Record<SensorStatus, { vi: string; en: string }> = {
  LIVE: { vi: 'Trực tiếp', en: 'Live' },
  STALE: { vi: 'Chưa cập nhật mới', en: 'Stale' },
  UNAVAILABLE: { vi: 'Mất tín hiệu', en: 'Unavailable' },
};
const GAS_MODEL_LABELS: Record<string, { vi: string; en: string }> = {
  SMOKE: { vi: 'Khói', en: 'Smoke' },
  LPG: { vi: 'Khí LPG', en: 'LPG' },
  CO2_EQ: { vi: 'CO₂ tương đương', en: 'CO₂ equivalent' },
};

const age = (ms: number | null, vi: boolean): string => {
  if (ms === null) return '—';
  if (ms < 1000) return vi ? 'Vừa xong' : `${ms} ms`;
  const seconds = ms / 1000;
  return seconds < 90 ? `${seconds.toFixed(1)} ${vi ? 'giây' : 's'}` : `${Math.round(seconds / 60)} ${vi ? 'phút' : 'min'}`;
};

/**
 * Live telemetry cards. Sensor state and hazard state are deliberately separate: a LIVE badge only
 * says the number is current, never that it is safe, and STALE/UNAVAILABLE never means safe either.
 * No threshold is evaluated here — WARNING/CRITICAL come from Backend alerts only.
 */
export function LiveEnvironmentCards({ view, vi, compact = false }: {
  view: LiveEnvironmentView; vi: boolean; compact?: boolean;
}) {
  const environment = view.environment;
  return <>{ORDER.map(key => {
    const descriptor = SENSOR_DESCRIPTORS[key];
    const reading = environment?.readings[key];
    const status: SensorStatus = reading?.status ?? 'UNAVAILABLE';
    const Icon = SENSOR_ICONS[key];
    const estimate = key === 'mq2RawAdc' ? environment?.mq2 ?? null
      : key === 'mq135RawAdc' ? environment?.mq135 ?? null : null;
    const ppm = status === 'UNAVAILABLE' ? null : estimate?.ppm ?? null;
    const value = ppm ?? reading?.value ?? null;
    const shownValue = value === null ? '--' : ppm === null
      ? value
      : value.toLocaleString(vi ? 'vi-VN' : 'en', { maximumFractionDigits: 1 });
    const gasModel = estimate && ppm !== null ? GAS_MODEL_LABELS[estimate.gas] : null;
    const outOfRange = estimate?.measurementStatus === 'BELOW_RANGE' || estimate?.measurementStatus === 'OUT_OF_RANGE';
    const ratio = status === 'UNAVAILABLE' ? null : estimate?.rsOverR0 ?? null;
    const title = vi ? descriptor.vi : descriptor.en;
    const displayUnit = ppm === null
      ? unitLabel(reading?.unit ?? descriptor.unit, vi)
      : vi ? 'ppm ước tính' : 'estimated ppm';
    return (
      <div key={key} data-testid={`${compact ? 'live-summary' : 'live-sensor'}-${key}`}
        data-metric={reading?.metric ?? descriptor.metric} data-status={status}
        data-calibration={estimate?.calibrationStatus ?? ''}
        data-measurement={estimate?.measurementStatus ?? ''}
        className={`${compact ? 'p-3 rounded-xl' : 'p-4 rounded-2xl shadow-2xs hover:shadow-md transition-all duration-200'} bg-white border border-slate-200/90 flex flex-col justify-between`}>
        <div className="flex items-center justify-between gap-2">
          <div className={`${compact ? 'w-7 h-7' : 'w-9 h-9'} rounded-xl border flex items-center justify-center shrink-0 ${SENSOR_COLORS[key]}`}>
            <Icon className="w-4 h-4" />
          </div>
          <span data-testid={`live-status-${key}`}
            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${STATUS_STYLE[status]}`}>
            {vi ? STATUS_TEXT[status].vi : STATUS_TEXT[status].en}
          </span>
        </div>
        <div className="mt-3">
          <div className="text-xs font-semibold text-slate-500">{title}</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 font-mono">
            <span className={`${compact ? 'text-base' : 'text-2xl'} font-black tracking-tight ${status === 'UNAVAILABLE' ? 'text-slate-400' : status === 'STALE' ? 'text-amber-700' : 'text-slate-900'}`}
              data-testid={`live-value-${key}`}>
              {shownValue}
            </span>
            <span className="text-xs font-bold text-slate-400" data-testid={`live-unit-${key}`}>
              {displayUnit}
            </span>
          </div>
          {ppm !== null && (gasModel || outOfRange) && (
            <p className={`mt-1 text-[11px] ${outOfRange ? 'text-amber-700' : 'text-slate-500'}`}>
              {gasModel?.[vi ? 'vi' : 'en']}
              {gasModel && outOfRange ? ' · ' : ''}
              {outOfRange ? (vi ? 'Ngoài dải mô hình' : 'Outside model range') : ''}
            </p>
          )}
          {ratio !== null && (
            <p className="mt-1 text-[11px] text-slate-500">
              {vi ? 'Tỷ lệ điện trở' : 'Resistance ratio'} (Rs/R0) {ratio.toLocaleString(vi ? 'vi-VN' : 'en', { maximumFractionDigits: 3 })}
            </p>
          )}
        </div>
        {!compact && <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
          <span>{vi ? 'Cập nhật cách đây' : 'Sample age'}</span>
          <span className="font-semibold text-slate-600" data-testid={`live-age-${key}`}>{age(reading?.ageMs ?? null, vi)}</span>
        </div>}
      </div>
    );
  })}</>;
}

/** Connection, snapshot phase and the Backend's own freshness window — not a safety verdict. */
export function LiveEnvironmentStatus({ view, vi, refresh, onViewDetails }: {
  view: LiveEnvironmentView; vi: boolean; refresh: () => void; onViewDetails?: () => void;
}) {
  const { environment, phase, connected } = view;
  const live = hasLiveReading(environment);
  const messages: Record<LiveEnvironmentView['phase'], string> = {
    idle: vi ? 'Chưa chọn ngôi nhà hoặc robot.' : 'Select a House and Robot.',
    loading: vi ? 'Đang tải số đo môi trường…' : 'Loading environment readings…',
    ready: '',
    absent: vi ? 'Robot chưa gửi dữ liệu môi trường.' : 'The robot has not sent environment data yet.',
    unauthorized: vi ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' : 'Session expired (401). Please sign in again.',
    forbidden: vi ? 'Bạn không có quyền xem robot của ngôi nhà này.' : 'You cannot view this House’s robot (403).',
    error: vi ? 'Không tải được số đo môi trường. Vui lòng thử lại.' : 'Could not load environment readings. Please retry.',
  };
  const failed = ['unauthorized', 'forbidden', 'error'].includes(phase);
  return <div data-testid="dashboard-live-environment-status" data-phase={phase}
    data-connected={connected ? 'true' : 'false'} data-live={live ? 'true' : 'false'}
    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-slate-50/70 px-4 py-2.5 text-xs shadow-2xs">
    <div role={failed ? 'alert' : 'status'} className="space-y-0.5 text-slate-600">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="flex items-center gap-1.5 font-bold text-slate-800">
          <span className={`w-2 h-2 rounded-full ${connected && live ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
          {vi ? 'Theo dõi môi trường trực tiếp' : 'Live environment (telemetry)'}
        </span>
        {environment?.receivedAt && <span className="text-slate-500 font-medium">
          • {vi ? 'Cập nhật lúc: ' : 'Received by Backend: '}
          <time dateTime={environment.receivedAt}>{new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-GB', {
            dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh',
          }).format(parseBackendDate(environment.receivedAt) || new Date(environment.receivedAt))}{vi ? '' : ' (UTC+7)'}</time>
        </span>}
        <span className="text-slate-400 font-medium hidden md:inline">
          • {vi
            ? 'Trạng thái này chỉ cho biết số liệu có đang cập nhật hay không; hệ thống sẽ tự gửi cảnh báo riêng nếu phát hiện bất thường.'
            : `Stale window: ${STALE_THRESHOLD_MS / 1000} s. Sensor state is not a safety verdict; anomalies are decided by the Backend.`}
        </span>
      </div>
      {messages[phase] && <p className="text-slate-500 text-[11px]">{messages[phase]}</p>}
      {!connected && <p className="font-semibold text-amber-700 text-[11px]">
        {vi ? 'Mất kết nối trực tiếp; các chỉ số có thể chưa được cập nhật mới nhất.' : 'Realtime disconnected; readings will age into stale.'}
      </p>}
    </div>
    <div className="flex items-center gap-2 shrink-0">
      {onViewDetails && (
        <button type="button" onClick={onViewDetails}
          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-100 hover:border-slate-300 transition-colors shadow-2xs cursor-pointer flex items-center gap-1 text-[11px]">
          <span>{vi ? 'Chi tiết tại Cảm biến an toàn' : 'View in Safety Sensors'}</span>
          <span aria-hidden="true">&rarr;</span>
        </button>
      )}
      <button type="button" onClick={refresh} disabled={phase === 'idle'}
        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50 transition-colors shadow-2xs cursor-pointer text-[11px]">
        {vi ? 'Làm mới số đo' : 'Reload snapshot'}
      </button>
    </div>
  </div>;
}

function formatAlertSeverityLabel(severity: string, vi: boolean, type: string): string {
  const normalized = severity.trim().toUpperCase();
  if (normalized === 'CRITICAL' || normalized === 'DANGER') {
    return vi ? 'Nguy hiểm' : 'CRITICAL';
  }
  if (normalized === 'WARNING' && (type === 'GAS' || type === 'AIR_QUALITY' || type === 'ENVIRONMENT_SENSOR_SATURATED')) {
    return vi ? 'Cảnh báo' : 'Warning';
  }
  if (normalized === 'HIGH' || normalized === 'WARNING') {
    return vi ? 'Cảnh báo cao' : 'High';
  }
  if (normalized === 'MEDIUM') {
    return vi ? 'Cảnh báo' : 'Medium';
  }
  if (normalized === 'LOW' || normalized === 'INFO') {
    return vi ? 'Thông tin' : 'Info';
  }
  return severity;
}

/** Backend alert episodes for this robot, if any; FE renders them and never derives them. */
export function EnvironmentAlertSummary({ alerts, vi }: {
  alerts: { id: string; metric: string | null; type: string; severity: string; status: string; title: string }[];
  vi: boolean;
}) {
  if (!alerts.length) return null;
  return <div data-testid="dashboard-environment-alerts"
    className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs space-y-1.5">
    <p className="font-semibold text-slate-700">{vi ? 'Cảnh báo môi trường' : 'Environment alerts'}</p>
    {alerts.map(alert => (
      <p key={alert.id} data-testid={`environment-alert-${alert.id}`} data-status={alert.status}
        data-severity={alert.severity} data-alert-type={alert.type} className="flex flex-wrap items-center gap-2">
        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
          alert.status === 'RESOLVED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : alert.severity === 'CRITICAL' ? 'bg-red-50 text-red-700 border-red-200'
            : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
          {alert.status === 'RESOLVED' ? (vi ? 'Đã hồi phục' : 'Recovered') : formatAlertSeverityLabel(alert.severity, vi, alert.type)}
        </span>
        <span className="font-semibold text-slate-700">{alert.title}</span>
      </p>
    ))}
  </div>;
}

export function EnvironmentSensorCards({ measurement, vi, compact = false }: {
  measurement: EnvironmentMeasurement | null; vi: boolean; compact?: boolean;
}) {
  const cards = [
    { key: 'temperature', title: vi ? 'Nhiệt độ' : 'Temperature', unit: '°C', Icon: Thermometer, color: 'text-amber-600 bg-amber-50 border-amber-100' },
    { key: 'smoke', title: vi ? 'Khói & Khí gas' : 'Smoke (MQ-2)', unit: vi ? 'Chỉ số đo' : 'ADC raw', Icon: Flame, color: 'text-orange-600 bg-orange-50 border-orange-100' },
    { key: 'humidity', title: vi ? 'Độ ẩm' : 'Humidity', unit: '%', Icon: Droplets, color: 'text-indigo-600 bg-indigo-50 border-indigo-100' },
    { key: 'air_quality_raw', title: vi ? 'Chất lượng không khí' : 'Air quality (MQ-135)', unit: vi ? 'Chỉ số đo' : 'ADC raw', Icon: Wind, color: 'text-sky-600 bg-sky-50 border-sky-100' },
  ] as const;
  return <>{cards.map(({ key, title, unit, Icon, color }) => (
    <div key={key} data-testid={`${compact ? 'summary' : 'sensor'}-${key}`}
      className={`${compact ? 'p-3 rounded-xl' : 'p-4 rounded-2xl shadow-2xs hover:shadow-md transition-all duration-200'} bg-white border border-slate-200/90 flex flex-col justify-between`}>
      <div className="flex items-center justify-between gap-2">
        <div className={`${compact ? 'w-7 h-7' : 'w-9 h-9'} rounded-xl border flex items-center justify-center shrink-0 ${color}`}>
          <Icon className="w-4 h-4" />
        </div>
        <span className="text-[10px] text-slate-400">{vi ? 'Theo lịch tuần tra' : 'Workflow'}</span>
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
        {vi ? 'Mức cao nhất ghi nhận được' : 'Maximum within the measurement'}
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
    idle: vi ? 'Chưa chọn ngôi nhà hoặc robot.' : 'Select a House and Robot.',
    loading: vi ? 'Đang tải kết quả đo gần nhất…' : 'Loading Workflow measurements…',
    ready: '',
    empty: vi ? 'Chưa có lần đo thành công' : 'No successful measurement yet',
    unauthorized: vi ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' : 'Session expired (401). Please sign in again.',
    forbidden: vi ? 'Bạn không có quyền xem lịch sử đo của ngôi nhà này.' : 'You cannot view this House’s measurement history (403).',
    incomplete: vi ? 'Chưa thể tải đầy đủ lịch sử đo; vui lòng thử lại sau.' : 'History search is incomplete. The latest measurement could not be verified.',
    error: vi ? 'Không tải được lịch sử đo. Vui lòng thử lại.' : 'Could not load measurement history. Please retry.',
  };
  const failed = ['unauthorized', 'forbidden', 'incomplete', 'error'].includes(phase);
  return <div data-testid="dashboard-environment-status" data-phase={phase} data-freshness={freshness}
    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
    <div role={failed ? 'alert' : 'status'} className="space-y-1 text-slate-600">
      <p className="font-semibold">{vi ? 'Lần đo môi trường gần nhất' : 'Latest environmental measurement'}</p>
      {messages[phase] && <p>{messages[phase]}</p>}
      {measurement && <>
        {failed && <p>{vi ? 'Đang hiển thị kết quả đã tải trước đó.' : 'Showing the previously loaded measurement.'}</p>}
        <p>
          {vi ? 'Thời gian ghi nhận: ' : 'Recorded at: '}
          {measurement.completedAt ? <time dateTime={measurement.completedAt}>{new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-GB', {
            dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh',
          }).format(parseBackendDate(measurement.completedAt) || new Date(measurement.completedAt))}{vi ? '' : ' (UTC+7)'}</time> : '—'}
        </p>
        <p className={freshness === 'stale' ? 'font-semibold text-amber-700' : 'text-slate-500'}>
          {freshness === 'stale' ? (vi ? 'Chưa cập nhật mới (hơn 60 giây trước)' : 'Stale data (>60 seconds)')
            : freshness === 'fresh' ? (vi ? 'Cập nhật gần đây (trong vòng 60 giây)' : 'Recent measurement (≤60 seconds)')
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
