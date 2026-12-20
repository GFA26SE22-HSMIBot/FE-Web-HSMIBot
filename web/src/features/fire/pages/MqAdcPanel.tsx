import { useEffect, useState } from 'react';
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

export function MqAdcPanel({ houseId, robotId, vi, owner }: {
  houseId: number; robotId: number; vi: boolean; owner: boolean;
}) {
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
      } finally { pending = false; }
    };
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => { active = false; controller.abort(); window.clearInterval(timer); };
  }, [base, robotId]);

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5" aria-label="MQ ADC">
      <h2 className="font-semibold text-slate-900">{vi ? 'Tín hiệu MQ theo ADC' : 'MQ sensor ADC'}</h2>
      {loadError && <p role="status" className="text-sm text-amber-800">{vi ? 'Không tải được dữ liệu ADC.' : 'ADC readings are unavailable.'}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {sensors.map(sensor => <Channel key={sensor} sensor={sensor} sample={samples.find(row => row.sensorType === sensor)}
          base={base} robotId={robotId} vi={vi} owner={owner} />)}
      </div>
    </section>
  );
}

function Channel({ sensor, sample, base, robotId, vi, owner }: {
  sensor: Sensor; sample?: Sample; base: string; robotId: number; vi: boolean; owner: boolean;
}) {
  const [draft, edit] = useState<Policy | null>(null);
  const [saved, setSaved] = useState<Policy | null>(null);
  const [history, setHistory] = useState<HistoryPoint[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const policy = draft ?? saved ?? sample?.policy ?? empty;
  const label = sensor === 'MQ2' ? 'MQ-2' : 'MQ-135';
  const labels = vi ? ['Cảnh báo', 'Nghiêm trọng', 'Xóa cảnh báo', 'Hạ mức nghiêm trọng']
    : ['Warning', 'Critical', 'Clear warning', 'Clear critical'];
  const status = sample?.status ?? 'UNAVAILABLE';

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      setSaved(await request<Policy>(`${base}/policies/${sensor}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(policy),
      }));
      edit(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally { setBusy(false); }
  }

  useEffect(() => {
    if (saved && sample?.policy && JSON.stringify(saved) === JSON.stringify(sample.policy)) setSaved(null);
  }, [saved, sample?.policy]);

  async function loadHistory() {
    setError('');
    try { setHistory(await request<HistoryPoint[]>(`${base}/robots/${robotId}/${sensor}/history`)); }
    catch { setError(vi ? 'Không tải được lịch sử ADC.' : 'Unable to load ADC history.'); }
  }

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-4">
      <div className="flex justify-between gap-3">
        <div><strong>{label}</strong><span className="ml-3 font-mono">{sample?.adc ?? '—'} ADC</span></div>
        <span className="font-mono text-sm" role="status">{status}</span>
      </div>
      <form onSubmit={save} className="grid grid-cols-2 gap-2 text-sm">
        <label className="col-span-2 flex items-center gap-2">
          <input type="checkbox" checked={policy.enabled} disabled={!owner} onChange={event => edit({ ...policy, enabled: event.target.checked })} />
          {vi ? 'Bật đánh giá ADC' : 'Enable ADC alerts'}
        </label>
        <label className="col-span-2 flex items-center gap-2">
          {vi ? 'Chiều tăng nguy cơ' : 'Hazard direction'}
          <select required value={policy.direction ?? ''} disabled={!owner} className="rounded border px-2 py-1"
            onChange={event => edit({ ...policy, direction: (event.target.value || null) as Policy['direction'] })}>
            <option value="">{vi ? 'Chọn sau khi đo' : 'Select after measurement'}</option>
            <option value="RISE">{vi ? 'ADC tăng' : 'ADC rises'}</option>
            <option value="FALL">{vi ? 'ADC giảm' : 'ADC falls'}</option>
          </select>
        </label>
        {limits.map((key, index) => <label className="grid gap-1" key={key}>{labels[index]}
          <input required type="number" min={0} max={1023} step={1} disabled={!owner} value={policy[key] ?? ''}
            className="min-w-0 rounded border px-2 py-1"
            onChange={event => edit({ ...policy, [key]: event.target.value === '' ? null : Number(event.target.value) })} />
        </label>)}
        {owner && <button type="submit" disabled={busy || draft === null}
          className="col-span-2 justify-self-start rounded bg-slate-900 px-3 py-1.5 text-white disabled:opacity-50">
          {vi ? 'Lưu ngưỡng' : 'Save thresholds'}
        </button>}
      </form>
      <button type="button" onClick={() => void loadHistory()} className="text-sm font-semibold text-blue-700">
        {vi ? 'Xem lịch sử ADC' : 'View ADC history'}
      </button>
      {history && (history.length ? <ul className="max-h-36 overflow-auto text-sm">
        {history.map(row => <li key={row.observedAt} className="flex justify-between gap-2 py-1">
          <time dateTime={row.observedAt}>{new Date(row.observedAt).toLocaleString(vi ? 'vi-VN' : 'en')}</time>
          <span>{row.adc} ADC · {row.status}</span>
        </li>)}
      </ul> : <p className="text-sm text-slate-500">{vi ? 'Chưa có mẫu.' : 'No samples yet.'}</p>)}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
