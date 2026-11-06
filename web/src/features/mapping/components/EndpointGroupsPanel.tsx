import { useEffect, useState, type FormEvent } from 'react';
import { Check, FolderKanban, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { EndpointGroupView, EndpointView, mappingApi } from '../../../services/mappingApi';
import { useAppTranslation } from '../../../i18n';

interface Props {
  mapId: number | null;
  endpoints: EndpointView[];
  isOwner: boolean;
  isDemoSelected: boolean;
  onToast: (message: string) => void;
}

export function EndpointGroupsPanel({ mapId, endpoints, isOwner, isDemoSelected, onToast }: Props) {
  const { isVI } = useAppTranslation();
  const [groups, setGroups] = useState<EndpointGroupView[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [endpointIds, setEndpointIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);

  const refresh = async () => {
    if (!mapId || isDemoSelected) { setGroups([]); return; }
    setLoading(true);
    setError('');
    try {
      const data = await mappingApi.listEndpointGroups(mapId);
      setGroups(data);
      if (selectedId && !data.some(item => item.groupId === selectedId)) setSelectedId(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không tải được nhóm điểm.');
    } finally { setLoading(false); }
  };

  useEffect(() => { void refresh(); }, [mapId, isDemoSelected]);

  const selectGroup = (group: EndpointGroupView) => {
    setSelectedId(group.groupId);
    setName(group.name);
    setDescription(group.description || '');
    setEndpointIds(group.endpointIds || []);
    setIsFormOpen(true);
  };

  const startNew = () => {
    setSelectedId(null);
    setName(isVI ? 'Nhóm điểm mới' : 'New Endpoint Group');
    setDescription('');
    setEndpointIds([]);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setSelectedId(null);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!mapId || !isOwner || !name.trim()) return;
    setSaving(true); setError('');
    try {
      const payload = { name: name.trim(), description: description.trim() || null };
      const saved = selectedId
        ? await mappingApi.updateEndpointGroup(mapId, selectedId, payload)
        : await mappingApi.createEndpointGroup(mapId, payload);
      const withMembers = await mappingApi.setEndpointGroupMembers(mapId, saved.groupId, endpointIds);
      await refresh();
      setIsFormOpen(false);
      setSelectedId(null);
      onToast(isVI ? 'Đã lưu nhóm điểm thành công.' : 'Endpoint group saved successfully.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể lưu nhóm điểm.');
    } finally { setSaving(false); }
  };

  const remove = async (group: EndpointGroupView) => {
    if (!mapId || !isOwner || pendingDeleteId !== group.groupId) return;
    setSaving(true); setError('');
    try {
      await mappingApi.deleteEndpointGroup(mapId, group.groupId);
      setGroups(current => current.filter(item => item.groupId !== group.groupId));
      setPendingDeleteId(null);
      if (selectedId === group.groupId) closeForm();
      onToast(isVI ? 'Đã xóa nhóm điểm thành công.' : 'Endpoint group deleted successfully.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể xóa nhóm điểm.'); }
    finally { setSaving(false); }
  };

  if (isDemoSelected || !mapId) return <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-xs text-slate-500">Nhóm điểm chỉ được lưu trên bản đồ của ngôi nhà.</div>;

  return <section className="space-y-3">
    <header className="flex items-center justify-between">
      <div><h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">{isVI ? 'Nhóm điểm đến' : 'Endpoint Groups'}</h3></div>
      <button type="button" onClick={() => void refresh()} disabled={loading} className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50" title={isVI ? "Tải lại" : "Refresh"}><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /></button>
    </header>
    {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">{error}</p>}
    <div className="space-y-2">
      {groups.map(group => <div key={group.groupId} className="space-y-1">
        <div className={`flex items-center gap-2 rounded-xl border p-3 transition ${selectedId === group.groupId && isFormOpen ? 'border-sky-400 bg-sky-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
        <button type="button" onClick={() => { if (selectedId === group.groupId && isFormOpen) { closeForm(); } else { selectGroup(group); } }} className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer">
          <FolderKanban className="h-4 w-4 shrink-0 text-sky-600" />
          <span className="min-w-0"><span className="block truncate text-xs font-semibold text-slate-800">{group.name}</span><span className="block text-[10px] text-slate-500">{group.endpointIds?.length || 0} endpoint</span></span>
        </button>
        {isOwner && <button type="button" onClick={() => pendingDeleteId === group.groupId ? void remove(group) : setPendingDeleteId(group.groupId)} disabled={saving} className={`rounded p-1.5 ${pendingDeleteId === group.groupId ? 'text-rose-700 hover:bg-rose-100' : 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'}`} aria-label={pendingDeleteId === group.groupId ? `Xác nhận xóa nhóm ${group.name}` : `Xóa nhóm ${group.name}`} title={pendingDeleteId === group.groupId ? 'Xác nhận xóa nhóm' : 'Xóa nhóm'}><Trash2 className="h-3.5 w-3.5" /></button>}
        </div>
        {pendingDeleteId === group.groupId && <div className="flex items-center justify-between gap-2 rounded-lg bg-rose-50 px-2 py-1.5 text-[10px] text-rose-800"><span>{isVI ? `Xóa nhóm “${group.name}”? Endpoint vẫn được giữ.` : `Delete group “${group.name}”? Endpoints will be retained.`}</span><button type="button" onClick={() => setPendingDeleteId(null)} className="shrink-0 font-semibold underline">{isVI ? 'Hủy' : 'Cancel'}</button></div>}
      </div>)}
      {!groups.length && !loading && <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">{isVI ? 'Chưa có nhóm endpoint nào.' : 'No endpoint groups yet.'}</div>}
    </div>
    {isOwner && !isFormOpen && (
      <button
        type="button"
        onClick={startNew}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-sky-300 bg-sky-50/70 py-2.5 text-xs font-semibold text-sky-700 hover:bg-sky-100/70 transition cursor-pointer"
      >
        <Plus className="h-4 w-4" />
        {isVI ? 'Thêm nhóm mới' : 'Add new group'}
      </button>
    )}

    {isOwner && isFormOpen && <form onSubmit={save} className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold text-slate-800">{selectedId ? (isVI ? 'Chỉnh sửa nhóm' : 'Edit group') : (isVI ? 'Tạo nhóm mới' : 'Create group')}</h4>
        <div className="flex items-center gap-2">
          {selectedId && (
            <button type="button" onClick={startNew} className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer">
              <Plus className="h-3.5 w-3.5" />{isVI ? 'Nhóm mới' : 'New group'}
            </button>
          )}
          <button type="button" onClick={closeForm} className="text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer">
            {isVI ? 'Đóng' : 'Close'}
          </button>
        </div>
      </div>
      <label className="block text-[11px] font-medium text-slate-600">{isVI ? 'Tên nhóm' : 'Group name'}<input required maxLength={255} value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-sky-400" /></label>
      <label className="block text-[11px] font-medium text-slate-600">{isVI ? 'Mô tả (không bắt buộc)' : 'Description (optional)'}<textarea maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} rows={2} className="mt-1 w-full resize-y rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-sky-400" /></label>
      <fieldset className="space-y-1.5"><legend className="mb-1 text-[11px] font-medium text-slate-600">{isVI ? 'Các endpoint theo thứ tự trong nhóm' : 'Endpoints ordered in this group'}</legend>
        {endpoints.map((endpoint, index) => <label key={endpoint.endpointId} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50"><input type="checkbox" checked={endpointIds.includes(endpoint.endpointId)} onChange={e => setEndpointIds(ids => e.target.checked ? [...ids, endpoint.endpointId] : ids.filter(id => id !== endpoint.endpointId))} className="accent-sky-600" /><span className="min-w-0 flex-1 truncate text-slate-700">{endpoint.name} <span className="text-slate-400">({endpoint.endpointKey})</span></span>{endpointIds.includes(endpoint.endpointId) && <span className="text-[10px] text-slate-400">#{endpointIds.indexOf(endpoint.endpointId) + 1 || index + 1}</span>}</label>)}
        {!endpoints.length && <p className="text-[11px] text-slate-400">{isVI ? 'Thêm endpoint vào bản đồ trước khi gán nhóm.' : 'Add endpoints to map before assigning to a group.'}</p>}
      </fieldset>
      {endpointIds.length > 0 && <div className="space-y-1 border-t border-slate-100 pt-2"><p className="text-[10px] font-semibold text-slate-600">{isVI ? 'Thứ tự thực hiện' : 'Execution order'}</p>{endpointIds.map((id, index) => {
        const endpoint = endpoints.find(item => item.endpointId === id);
        if (!endpoint) return null;
        return <div key={id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5 text-[11px]"><span className="w-4 text-slate-400">{index + 1}.</span><span className="min-w-0 flex-1 truncate text-slate-700">{endpoint.name}</span><button type="button" disabled={index === 0} onClick={() => setEndpointIds(ids => { const next = [...ids]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })} className="rounded px-1.5 py-1 text-slate-600 hover:bg-white disabled:opacity-30" aria-label={`Chuyển ${endpoint.name} lên`}>↑</button><button type="button" disabled={index === endpointIds.length - 1} onClick={() => setEndpointIds(ids => { const next = [...ids]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; return next; })} className="rounded px-1.5 py-1 text-slate-600 hover:bg-white disabled:opacity-30" aria-label={`Chuyển ${endpoint.name} xuống`}>↓</button></div>;
      })}</div>}
      <button type="submit" disabled={saving || !name.trim()} className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50"><Check className="h-3.5 w-3.5" />{saving ? (isVI ? 'Đang lưu…' : 'Saving…') : (isVI ? 'Lưu nhóm' : 'Save group')}</button>
    </form>}
  </section>;
}
