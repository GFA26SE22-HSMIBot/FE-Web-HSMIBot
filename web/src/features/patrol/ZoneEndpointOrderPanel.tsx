import React, { useEffect, useRef, useState } from 'react';
import { mappingApi, EndpointView } from '../../services/mappingApi';

export const ZoneEndpointOrderPanel: React.FC<{ mapId: number; zoneId: number; endpoints: EndpointView[]; vi: boolean }> = ({ mapId, zoneId, endpoints, vi }) => {
  const [ordered, setOrdered] = useState<EndpointView[]>([]), [loading, setLoading] = useState(true), [saving, setSaving] = useState(false), [error, setError] = useState(''), [saved, setSaved] = useState(false), [reload, setReload] = useState(0);
  const alive = useRef(true);
  const [loadFailed, setLoadFailed] = useState(false);
  useEffect(() => {
    alive.current = true; const controller = new AbortController(); setLoading(true); setError(''); setSaved(false); setLoadFailed(false);
    mappingApi.zoneEndpoints(mapId, zoneId, controller.signal).then(value => { if (!controller.signal.aborted) setOrdered(value); }).catch(e => { if (!controller.signal.aborted) { setError(e.message); setLoadFailed(true); } }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { alive.current = false; controller.abort(); };
  }, [mapId, zoneId, reload]);
  const change = (value: EndpointView[]) => { setOrdered(value); setSaved(false); };
  const move = (index: number, delta: number) => { const next = [...ordered]; [next[index], next[index+delta]] = [next[index+delta], next[index]]; change(next); };
  const save = async () => {
    if (saving) return; setSaving(true); setError('');
    try { const result = await mappingApi.replaceZoneEndpoints(mapId, zoneId, ordered.map(e => e.endpointId)); if (alive.current) { setOrdered(result); setSaved(true); } }
    catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'Error'); }
    finally { if (alive.current) setSaving(false); }
  };
  return <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3">
    <legend className="px-1 text-xs font-semibold">{vi ? 'Endpoint của Zone · thứ tự tuần tra (tối đa 16)' : 'Zone endpoints · patrol order (maximum 16)'}</legend>
    {loading ? <p className="text-xs">{vi ? 'Đang tải…' : 'Loading…'}</p> : <>
      <ol className="space-y-1">{ordered.map((endpoint, i) => <li key={endpoint.endpointId} className="flex items-center justify-between gap-2 text-xs"><span>{i+1}. {endpoint.name} · {endpoint.endpointKey}</span><span className="flex gap-2"><button type="button" disabled={saving || i === 0} aria-label={`Move ${endpoint.endpointKey} up`} onClick={() => move(i,-1)}>↑</button><button type="button" disabled={saving || i === ordered.length-1} aria-label={`Move ${endpoint.endpointKey} down`} onClick={() => move(i,1)}>↓</button><button type="button" disabled={saving} aria-label={`Remove ${endpoint.endpointKey}`} onClick={() => change(ordered.filter(e => e.endpointId !== endpoint.endpointId))}>×</button></span></li>)}</ol>
      <select aria-label={vi ? 'Thêm Endpoint vào Zone' : 'Add endpoint to Zone'} className="w-full rounded-lg border p-2 text-xs" value="" disabled={saving || loadFailed || ordered.length >= 16} onChange={e => { const endpoint = endpoints.find(x => x.endpointId === Number(e.target.value)); if (endpoint) change([...ordered,endpoint]); }}>
        <option value="">{vi ? 'Thêm Endpoint…' : 'Add endpoint…'}</option>{endpoints.filter(e => !ordered.some(x => x.endpointId === e.endpointId)).map(e => <option key={e.endpointId} value={e.endpointId} disabled={e.zoneId != null && e.zoneId !== zoneId}>{e.name} · {e.endpointKey}{e.zoneId != null && e.zoneId !== zoneId ? (vi ? ' · thuộc Zone khác' : ' · assigned to another Zone') : ''}</option>)}
      </select>
      {!ordered.length && <p className="text-xs text-amber-800">{vi ? 'Cần ít nhất một Endpoint để chạy PATROL_ZONE.' : 'At least one Endpoint is required to execute PATROL_ZONE.'}</p>}
      <p className="text-xs text-slate-500">{vi ? 'Lưu thứ tự này cập nhật cấu hình Zone cho cả nhà, độc lập với nút Lưu bước.' : 'Saving this order updates the House Zone configuration separately from Save step.'}</p>
      <button type="button" disabled={saving || loadFailed || ordered.length > 16} onClick={() => void save()} className="rounded-lg bg-sky-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{vi ? 'Lưu thứ tự Endpoint' : 'Save endpoint order'}</button>
      {saved && <p role="status" className="text-xs text-emerald-700">{vi ? 'Đã lưu thứ tự Endpoint.' : 'Endpoint order saved.'}</p>}
    </>}
    {!!error && <div role="alert" className="text-xs text-rose-700">{error}<button type="button" className="ml-2 underline" onClick={() => setReload(n=>n+1)}>{vi ? 'Tải lại' : 'Reload'}</button></div>}
  </fieldset>;
};
