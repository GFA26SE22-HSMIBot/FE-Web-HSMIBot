import { useEffect, useState } from 'react';
import { Check, ChevronDown, Flame, History, Wind } from 'lucide-react';
import { ShimmerBlock } from '../../../components/ui/SkeletonShimmer';
import { useAppTranslation } from '../../../i18n';
import { AlertSwitch, SaveThresholds, ThresholdField } from './SensorControls';
import { authApi } from '../../../services/authApi';

type Sensor = 'MQ2' | 'MQ135';
type Policy = {
  enabled: boolean;
  direction: 'RISE' | 'FALL' | null;
  warning: number | null;
  critical: number | null;
  warningClear: number | null;
  criticalClear: number | null;
};
type Sample = { sensorType: Sensor; adc: number | null; status: string; observedAt: string | null; policy: Policy };
type HistoryPoint = { adc: number; status: string; observedAt: string };

const sensors: Sensor[] = ['MQ2', 'MQ135'];
const limits = ['warning', 'critical', 'warningClear', 'criticalClear'] as const;
const empty: Policy = { enabled: false, direction: null, warning: null, critical: null, warningClear: null, criticalClear: null };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await authApi.authFetch(path, init);
  const payload = await response.json();
  if (!response.ok) throw new Error(payload?.message || String(response.status));
  return payload.data as T;
}

export function MqAdcPanel({ houseId, robotId, owner }: {
  houseId: number; robotId: number; owner: boolean;
}) {
  const { isVI: vi } = useAppTranslation();
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [loadError, setLoadError] = useState(false);
  const base = `/api/houses/${houseId}/mq-adc`;
  useEffect(() => {
    let active = true;
    let pending = false;
    const controller = new AbortController();
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const data = await request<Sample[]>(`${base}/robots/${robotId}`, { signal: controller.signal });
        if (active) { setSamples(data); setLoadError(false); }
      } catch {
        if (active) { setLoadError(true); setSamples([]); }
      } finally {
        pending = false;
        if (active) setHasLoadedOnce(true);
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => { active = false; controller.abort(); window.clearInterval(timer); };
  }, [base, robotId]);

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-6" aria-label="MQ ADC" aria-busy={!hasLoadedOnce}>
      {loadError && <p role="status" className="col-span-full rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">
        {vi ? 'Không tải được dữ liệu ADC.' : 'ADC readings are unavailable.'}
      </p>}
      {sensors.map(sensor => hasLoadedOnce ? (
        <Channel key={sensor} sensor={sensor} sample={samples.find(row => row.sensorType === sensor)}
          base={base} robotId={robotId} owner={owner} />
      ) : (
        <div key={sensor} className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
          <ShimmerBlock className="h-12 w-3/4 rounded-xl" />
          <ShimmerBlock className="h-9 rounded-xl" />
          <ShimmerBlock className="h-48 rounded-2xl" />
          <ShimmerBlock className="h-8 w-32 ml-auto rounded-xl" />
        </div>
      ))}
    </section>
  );
}

function statusLabel(status: string, vi: boolean) {
  switch (status) {
    case 'NORMAL': return vi ? 'Bình thường' : 'Normal';
    case 'WARNING': return vi ? 'Cảnh báo' : 'Warning';
    case 'CRITICAL': return vi ? 'Khẩn cấp' : 'Critical';
    case 'DISABLED': return vi ? 'Đã tắt cảnh báo' : 'Alerts off';
    case 'STALE': return vi ? 'Chưa cập nhật' : 'Stale';
    default: return vi ? 'Mất tín hiệu' : 'No signal';
  }
}

function AdcGauge({ policy }: { policy: Policy }) {
  const { t, isVI } = useAppTranslation();
  const { direction, warning, critical } = policy;
  const falling = direction === 'FALL';
  if (!direction || warning == null || critical == null ||
      (falling ? warning <= critical : warning >= critical) ||
      Math.min(warning, critical) < 0 || Math.max(warning, critical) > 1023) {
    return (
      <div className="space-y-1.5 pt-1">
        <p className="text-[11px] text-slate-500">{isVI ? 'Chọn chiều và nhập hai ngưỡng để xem thang cảnh báo.' : 'Select a direction and enter both thresholds to preview the scale.'}</p>
        <div className="h-3 rounded-full bg-slate-100" />
      </div>
    );
  }
  const normalCount = falling ? 1023 - warning : warning;
  const warningCount = Math.abs(critical - warning);
  return (
    <div className="space-y-1.5 pt-1">
      <div className={`flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider ${falling ? 'flex-row-reverse' : ''}`}>
        <span className="text-emerald-700">● {isVI ? 'Bình thường' : 'Normal'} ({falling ? '>' : '<'}{warning})</span>
        <span className="text-amber-700">● {t('fire:warningZone')} ({falling ? critical + 1 : warning} – {falling ? warning : critical - 1})</span>
        <span className="text-red-700">● {t('fire:criticalZone')} ({falling ? '≤' : '≥'}{critical})</span>
      </div>
      <div className={`h-3 w-full rounded-full overflow-hidden flex ${falling ? 'flex-row-reverse' : ''}`}>
        <div className="bg-emerald-500" style={{ width: `${normalCount / 1024 * 100}%` }} />
        <div className="bg-amber-400" style={{ width: `${warningCount / 1024 * 100}%` }} />
        <div className="bg-red-500 flex-1" />
      </div>
    </div>
  );
}

function Channel({ sensor, sample, base, robotId, owner }: {
  sensor: Sensor; sample?: Sample; base: string; robotId: number; owner: boolean;
}) {
  const { t, isVI: vi } = useAppTranslation();
  const [historyLoading, setHistoryLoading] = useState(false);
  const [draft, edit] = useState<Policy | null>(null);
  const [saved, setSaved] = useState<Policy | null>(null);
  const [history, setHistory] = useState<HistoryPoint[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const policy = draft ?? saved ?? sample?.policy ?? empty;
  const label = sensor === 'MQ2' ? 'MQ-2' : 'MQ-135';
  const Icon = sensor === 'MQ2' ? Flame : Wind;
  const disabled = !owner || busy || !sample;
  const { direction, warning, warningClear, critical, criticalClear } = policy;
  const complete = direction && limits.every(key => policy[key] != null);
  const invalidOrder = complete && (direction === 'RISE'
    ? !(warningClear < warning && warning <= criticalClear && criticalClear < critical)
    : !(warningClear > warning && warning >= criticalClear && criticalClear > critical));
  const invalidRange = limits.some(key => policy[key] != null &&
    (!Number.isInteger(policy[key]) || policy[key] < 0 || policy[key] > 1023));
  const canSave = !disabled && draft && complete && !invalidOrder && !invalidRange;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!canSave) return;
    setBusy(true);
    setError('');
    try {
      setSaved(await request<Policy>(`${base}/policies/${sensor}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(policy),
      }));
      edit(null);
    } catch {
      setError(t('fire:saveFailed'));
    } finally { setBusy(false); }
  }

  useEffect(() => {
    if (saved && sample?.policy && JSON.stringify(saved) === JSON.stringify(sample.policy)) setSaved(null);
  }, [saved, sample?.policy]);

  async function loadHistory() {
    setError('');
    if (history) { setHistory(null); return; }
    setHistoryLoading(true);
    try { setHistory(await request<HistoryPoint[]>(`${base}/robots/${robotId}/${sensor}/history`)); }
    catch { setError(vi ? 'Không tải được lịch sử ADC.' : 'Unable to load ADC history.'); }
    finally { setHistoryLoading(false); }
  }

  return (
    <form aria-label={label} onSubmit={save} className="min-w-0 bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-2xs flex flex-col justify-between">
      <div className="p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className={`w-12 h-12 shrink-0 rounded-2xl flex items-center justify-center border border-slate-100 shadow-2xs ${
              sensor === 'MQ2' ? 'bg-orange-50 text-orange-600' : 'bg-sky-50 text-sky-600'
            }`}>
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">{vi ? `Cảm biến ${label}` : `${label} sensor`}</h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {sensor === 'MQ2'
                  ? (vi ? 'Theo dõi tín hiệu khói và khí dễ cháy trong nhà.' : 'Monitors smoke and flammable gas signals indoors.')
                  : (vi ? 'Theo dõi sự thay đổi chất lượng không khí trong nhà.' : 'Monitors indoor air quality changes.')}
              </p>
            </div>
          </div>
          <AlertSwitch name={label} enabled={policy.enabled} disabled={disabled}
            onChange={enabled => edit({ ...policy, enabled })} />
        </div>
        <div className="flex flex-wrap gap-1 items-center justify-between text-[11px] font-semibold text-slate-500 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-100">
          <span>{vi ? 'Phạm vi đo' : t('fire:hardwareRange')} <strong className="text-slate-800">0 - 1023 ADC</strong></span>
          <span>{t('fire:measurementUnit')}: <strong className="text-slate-800">ADC</strong></span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600">
          <label className="flex items-center flex-wrap gap-2">
            {vi ? 'Nguy cơ tăng khi' : 'Risk increases when'}
            <span className="relative">
              <select required value={direction ?? ''} disabled={disabled}
                className="appearance-none rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-8 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-blue-200"
                onChange={event => edit({ ...policy, direction: (event.target.value || null) as Policy['direction'] })}>
                <option value="">{vi ? 'Chọn sau khi đo' : 'Select after measuring'}</option>
                <option value="RISE">{vi ? 'ADC tăng' : 'ADC rises'}</option>
                <option value="FALL">{vi ? 'ADC giảm' : 'ADC falls'}</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            </span>
          </label>
          <span role="status">
            {sample?.adc != null && <strong className="text-slate-800">{sample.adc} ADC · </strong>}
            {statusLabel(sample?.status, vi)}
          </span>
        </div>
        <AdcGauge policy={policy} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <ThresholdField level="warning" label={t('fire:warningThresholdLabel')} unit="ADC"
            disabled={disabled} value={warning} onChange={warning => edit({ ...policy, warning })}
            recovery={{
              label: vi ? 'Ngưỡng xóa cảnh báo' : 'Clear warning at',
              value: warningClear,
              onChange: warningClear => edit({ ...policy, warningClear }),
            }} />
          <ThresholdField level="critical" label={t('fire:criticalThresholdLabel')} unit="ADC"
            disabled={disabled} value={critical} onChange={critical => edit({ ...policy, critical })}
            recovery={{
              label: vi ? 'Ngưỡng hạ mức khẩn cấp' : 'Clear critical at',
              value: criticalClear,
              onChange: criticalClear => edit({ ...policy, criticalClear }),
            }} />
        </div>
        {invalidRange && <p role="alert" className="text-xs font-semibold text-red-700">
          {vi ? 'Nhập số nguyên từ 0 đến 1023.' : 'Enter a whole number from 0 to 1023.'}
        </p>}
        {!invalidRange && invalidOrder && <p role="alert" className="text-xs font-semibold text-red-700">
          {direction === 'RISE'
            ? (vi ? 'Xóa cảnh báo < Cảnh báo sớm ≤ Hạ mức khẩn cấp < Khẩn cấp.' : 'Clear warning < Warning ≤ Clear critical < Critical.')
            : (vi ? 'Xóa cảnh báo > Cảnh báo sớm ≥ Hạ mức khẩn cấp > Khẩn cấp.' : 'Clear warning > Warning ≥ Clear critical > Critical.')}
        </p>}
        <button type="button" onClick={loadHistory} disabled={historyLoading} aria-expanded={history !== null}
          className="flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-900 cursor-pointer">
          <History className="w-3.5 h-3.5" />
          {history ? (vi ? 'Ẩn lịch sử ADC' : 'Hide ADC history') : (vi ? 'Xem lịch sử ADC' : 'View ADC history')}
        </button>
        {historyLoading && <ShimmerBlock className="h-16 rounded-xl" />}
        {history && (history.length ? <ul className="max-h-36 overflow-auto text-xs divide-y divide-slate-100 text-slate-600">
          {history.map(row => <li key={row.observedAt} className="flex flex-wrap justify-between gap-2 py-2">
            <time dateTime={row.observedAt}>{new Date(row.observedAt).toLocaleString(vi ? 'vi-VN' : 'en')}</time>
            <span>{row.adc} ADC · {statusLabel(row.status, vi)}</span>
          </li>)}
        </ul> : <p className="text-xs text-slate-500">{vi ? 'Chưa có mẫu.' : 'No samples yet.'}</p>)}
        {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      </div>
      {owner && (
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 font-medium" role="status">
            {draft ? (vi ? 'Chưa lưu thay đổi' : 'Unsaved changes') : !sample ? '—' : policy.enabled ? (
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <Check className="w-3 h-3" />{t('fire:monitoringEnabled')}
              </span>
            ) : t('fire:monitoringDisabled')}
          </span>
          <SaveThresholds busy={busy} changed={!!draft} disabled={!canSave} />
        </div>
      )}
    </form>
  );
}
