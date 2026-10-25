import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Database, RefreshCw, Save, ShieldOff, Trash2 } from 'lucide-react';
import { MapDependencies, MapView, mappingApi } from '../../../services/mappingApi';

interface Props {
  map: MapView | null;
  isOwner: boolean;
  isDemoSelected: boolean;
  onMapUpdated: (map: MapView) => void;
  onMapDeleted: () => void;
  onToast: (message: string) => void;
}

const dependencyLabels: Array<[keyof MapDependencies, string]> = [
  ['zoneCount', 'Khu vực'], ['endpointCount', 'Endpoint'], ['groupCount', 'Nhóm endpoint'],
  ['robotCount', 'Robot đang gán'], ['activeMissionCount', 'Nhiệm vụ đang chạy'], ['historyReferenceCount', 'Tham chiếu lịch sử']
];

export function MapLifecyclePanel({ map, isOwner, isDemoSelected, onMapUpdated, onMapDeleted, onToast }: Props) {
  const [dependencies, setDependencies] = useState<MapDependencies | null>(null);
  const [name, setName] = useState(map?.mapName || '');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [detachRobots, setDetachRobots] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletePhrase, setDeletePhrase] = useState('');

  const refresh = async () => {
    if (!map || isDemoSelected) { setDependencies(null); return; }
    setLoading(true); setError('');
    try { setDependencies(await mappingApi.getMapDependencies(map.mapId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Không tải được các dữ liệu đang tham chiếu.'); }
    finally { setLoading(false); }
  };

  useEffect(() => { setName(map?.mapName || ''); void refresh(); }, [map?.mapId, map?.mapName, isDemoSelected]);

  const saveName = async (event: FormEvent) => {
    event.preventDefault();
    if (!map || !isOwner || !name.trim() || name.trim() === map.mapName) return;
    setSaving(true); setError('');
    try {
      const updated = await mappingApi.renameMap(map.mapId, name.trim());
      onMapUpdated(updated);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể đổi tên bản đồ.'); }
    finally { setSaving(false); }
  };

  const deactivate = async () => {
    if (!map || !isOwner) return;
    setSaving(true); setError('');
    try {
      const updated = await mappingApi.deactivateMap(map.mapId, { status: 'INACTIVE', deactivateZones: true, detachInactiveRobots: detachRobots });
      onMapUpdated(updated); setConfirmDeactivate(false); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể vô hiệu hóa bản đồ.'); }
    finally { setSaving(false); }
  };

  const deleteMap = async () => {
    if (!map || !isOwner || !dependencies || deletePhrase !== map.mapName) return;
    setSaving(true); setError('');
    try { await mappingApi.deleteMap(map.mapId); onMapDeleted(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể xóa bản đồ.'); }
    finally { setSaving(false); }
  };

  if (isDemoSelected || !map) return <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-xs text-slate-500">Thông tin vòng đời chỉ có trên bản đồ được lưu ở backend.</div>;
  const canDelete = dependencies && dependencies.zoneCount === 0 && dependencies.endpointCount === 0 && dependencies.groupCount === 0 && dependencies.robotCount === 0 && dependencies.activeMissionCount === 0 && dependencies.historyReferenceCount === 0;

  return <section className="space-y-4">
    <header className="flex items-center justify-between"><div><h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">Quản lý bản đồ</h3><p className="text-[11px] text-slate-500">Đổi tên, kiểm tra liên kết và quản lý trạng thái.</p></div><button type="button" onClick={() => void refresh()} disabled={loading} className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50" title="Tải ràng buộc mới nhất"><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /></button></header>
    {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">{error}</p>}
    <form onSubmit={saveName} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      <label className="block text-[11px] font-medium text-slate-600">Tên bản đồ<input value={name} onChange={e => setName(e.target.value)} maxLength={255} required disabled={!isOwner} className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-sky-400 disabled:bg-slate-50" /></label>
      {isOwner && <button type="submit" disabled={saving || !name.trim() || name.trim() === map.mapName} className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Save className="h-3.5 w-3.5" />Lưu tên</button>}
      {!isOwner && <p className="text-[10px] text-slate-500">Chỉ chủ nhà có thể đổi tên hoặc thay đổi trạng thái bản đồ.</p>}
    </form>
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-3 flex items-center gap-2"><Database className="h-4 w-4 text-sky-600" /><div><h4 className="text-xs font-bold text-slate-800">Dữ liệu đang liên kết</h4><p className="text-[10px] text-slate-500">Làm mới trước khi xóa để kiểm tra trạng thái mới nhất.</p></div></div>
      {loading && <p className="text-xs text-slate-500">Đang tải…</p>}
      {dependencies && <><dl className="grid grid-cols-2 gap-2">{dependencyLabels.map(([key, label]) => <div key={key} className="rounded-lg bg-slate-50 px-2.5 py-2"><dt className="text-[10px] text-slate-500">{label}</dt><dd className="mt-0.5 text-sm font-bold text-slate-800">{dependencies[key] as number}</dd></div>)}</dl>
        {!!dependencies.references?.length && <div className="mt-3 space-y-1 border-t border-slate-100 pt-2"><p className="text-[10px] font-semibold text-slate-600">Một số tham chiếu</p>{dependencies.references.map(ref => <p key={`${ref.type}-${ref.id}`} className="truncate text-[10px] text-slate-500">{ref.type} · {ref.name} · {ref.status}</p>)}</div>}
      </>}
    </div>
    {isOwner && map.status !== 'INACTIVE' && <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
      <div className="flex gap-2"><ShieldOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" /><div><h4 className="text-xs font-bold text-amber-900">Vô hiệu hóa bản đồ</h4><p className="mt-1 text-[11px] leading-relaxed text-amber-800">Map và các Zone ACTIVE sẽ ngừng được sử dụng. Nhiệm vụ đang hoạt động có thể khiến BE từ chối thao tác.</p></div></div>
      {dependencies?.robotCount ? <label className="flex items-start gap-2 text-[11px] text-amber-900"><input type="checkbox" checked={detachRobots} onChange={e => setDetachRobots(e.target.checked)} className="mt-0.5 accent-amber-600" />Cho phép gỡ bản đồ khỏi {dependencies.robotCount} robot đang gán (robot không có nhiệm vụ hoạt động).</label> : null}
      {confirmDeactivate ? <div className="flex gap-2"><button type="button" onClick={() => setConfirmDeactivate(false)} className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-700">Quay lại</button><button type="button" onClick={() => void deactivate()} disabled={saving || !dependencies || Boolean(dependencies.activeMissionCount) || Boolean(dependencies.robotCount && !detachRobots)} className="flex-1 rounded-lg bg-amber-700 px-2 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Đang xử lý…' : 'Xác nhận'}</button></div> : <button type="button" onClick={() => setConfirmDeactivate(true)} disabled={!dependencies || loading} title={!dependencies ? 'Cần tải được dữ liệu liên kết trước khi tiếp tục' : undefined} className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50">Vô hiệu hóa bản đồ</button>}
    </div>}
    {isOwner && <div className="space-y-2 rounded-xl border border-rose-200 bg-white p-3">
      <div className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" /><div><h4 className="text-xs font-bold text-rose-800">Xóa bản đồ</h4><p className="mt-1 text-[11px] text-slate-600">BE chỉ cho xóa khi không còn Zone, Endpoint, nhóm, robot, nhiệm vụ hoặc lịch sử tham chiếu.</p></div></div>
      {confirmDelete && <label className="block text-[11px] text-slate-600">Nhập tên bản đồ <b>{map.mapName}</b> để xác nhận<input value={deletePhrase} onChange={e => setDeletePhrase(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-800" /></label>}
      {confirmDelete ? <div className="flex gap-2"><button type="button" onClick={() => { setConfirmDelete(false); setDeletePhrase(''); }} className="flex-1 rounded-lg border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-700">Hủy</button><button type="button" onClick={() => void deleteMap()} disabled={saving || !canDelete || deletePhrase !== map.mapName} className="flex-1 rounded-lg bg-rose-600 px-2 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Đang xóa…' : 'Xóa vĩnh viễn'}</button></div> : <button type="button" onClick={() => setConfirmDelete(true)} disabled={!canDelete} title={!canDelete ? 'Còn dữ liệu đang tham chiếu bản đồ' : undefined} className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 className="h-3.5 w-3.5" />{canDelete ? 'Xóa bản đồ' : 'Chưa thể xóa: còn dữ liệu liên kết'}</button>}
    </div>}
  </section>;
}
