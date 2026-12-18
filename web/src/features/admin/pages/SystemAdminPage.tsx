import { useModalFocus } from '../../../components/ui/useModalFocus';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Check, ChevronRight, ClipboardList, LockKeyhole, RefreshCw, Search, Settings2, ShieldCheck, UserRoundCog } from 'lucide-react';
import { AdminAccount, AdminPage, AuditEvent, SystemSetting, adminApi } from '../../../services';
import { UserProfile } from '../../../types';
import { formatDateTime } from '../../../utils/dateTime';
import { AdminSection } from '../../../layouts/MainLayout/Sidebar';
import {
  AdminAuditSkeleton,
  AdminMaintenanceSkeleton,
  AdminTableSkeleton,
} from '../../../components/ui/SkeletonShimmer';

type Section = AdminSection;
type Props = { lang: 'vi' | 'en'; currentUser: UserProfile; adminSection?: AdminSection };
const labels = {
  vi: { title: 'Quản trị hệ thống', subtitle: 'Quản lý tài khoản và các hoạt động quản trị cấp hệ thống.', accounts: 'Tài khoản', audit: 'Nhật ký bảo mật', maintenance: 'Thông báo bảo trì', search: 'Tìm theo tên hoặc email', refresh: 'Làm mới', loading: 'Đang tải dữ liệu…', empty: 'Không có dữ liệu ở trang này.', previous: 'Trước', next: 'Sau', email: 'Email', name: 'Họ và tên', role: 'Vai trò hệ thống', status: 'Trạng thái', verified: 'Email xác minh', actions: 'Thao tác', details: 'Chi tiết tài khoản', deactivate: 'Vô hiệu hóa', reactivate: 'Kích hoạt lại', self: 'Tài khoản đang đăng nhập', active: 'Đang hoạt động', inactive: 'Đã vô hiệu hóa', pending: 'Chờ xác minh', verifiedYes: 'Đã xác minh', verifiedNo: 'Chưa xác minh', confirmTitle: 'Xác nhận thay đổi tài khoản', reason: 'Lý do quản trị', password: 'Mật khẩu hiện tại', googleToken: 'Mã xác thực Google', verify: 'Xác thực và tiếp tục', cancel: 'Hủy', save: 'Lưu thay đổi', settingTitle: 'Thông báo bảo trì', settingHelp: 'Nội dung này được lưu trong cấu hình hệ thống. Tối đa 1.000 ký tự.', settingPlaceholder: 'Ví dụ: Hệ thống sẽ bảo trì từ 23:00 đến 23:30.', noSetting: 'Chưa có thông báo bảo trì.', event: 'Sự kiện', actor: 'Người thực hiện', target: 'Đối tượng', outcome: 'Kết quả', time: 'Thời gian', reasonLabel: 'Lý do', error: 'Không thể tải dữ liệu. Vui lòng kiểm tra quyền quản trị viên và kết nối máy chủ.', saved: 'Đã lưu thành công.', proofGoogle: 'Dán mã xác thực từ tài khoản Google đã liên kết để xác nhận lại.', selfNo: 'Không thể vô hiệu hóa tài khoản đang dùng.', accountCount: 'tài khoản', page: 'Trang', of: '/', auditEmpty: 'Chưa có sự kiện quản trị.' },
  en: { title: 'System administration', subtitle: 'Manage accounts and system-level administration activity.', accounts: 'Accounts', audit: 'Security audit', maintenance: 'Maintenance message', search: 'Search name or email', refresh: 'Refresh', loading: 'Loading…', empty: 'No records on this page.', previous: 'Previous', next: 'Next', email: 'Email', name: 'Full name', role: 'System role', status: 'Status', verified: 'Email verified', actions: 'Actions', details: 'Account details', deactivate: 'Deactivate', reactivate: 'Reactivate', self: 'Signed-in account', active: 'Active', inactive: 'Inactive', pending: 'Pending verification', verifiedYes: 'Verified', verifiedNo: 'Not verified', confirmTitle: 'Confirm account change', reason: 'Administrative reason', password: 'Current password', googleToken: 'Google ID Token', verify: 'Verify and continue', cancel: 'Cancel', save: 'Save changes', settingTitle: 'Maintenance message', settingHelp: 'Saved as a system setting. Maximum 1,000 characters.', settingPlaceholder: 'For example: The system will be under maintenance from 23:00 to 23:30.', noSetting: 'No maintenance message has been set.', event: 'Event', actor: 'Actor', target: 'Target', outcome: 'Outcome', time: 'Time', reasonLabel: 'Reason', error: 'Could not load data. Check ADMIN access and BE connectivity.', saved: 'Saved successfully.', selfNo: 'You cannot deactivate the account you are using.', accountCount: 'accounts', page: 'Page', of: '/', auditEmpty: 'No administration events yet.' },
};
const AUDIT_ACTION_VI: Record<string, string> = {
  ACCOUNT_REACTIVATED: 'Kích hoạt lại tài khoản',
  ACCOUNT_DEACTIVATED: 'Vô hiệu hóa tài khoản',
  SYSTEM_SETTING_UPDATED: 'Cập nhật cấu hình hệ thống',
  HOUSE_POLICY_UPDATED: 'Cập nhật quyền truy cập ngôi nhà',
  TEST: 'Kiểm tra hệ thống',
};
const AUDIT_TARGET_TYPE_VI: Record<string, string> = {
  ACCOUNT: 'Tài khoản',
  SYSTEM_SETTING: 'Cấu hình hệ thống',
  HOUSE: 'Ngôi nhà',
};
const AUDIT_OUTCOME_VI: Record<string, string> = {
  SUCCESS: 'Thành công',
  FAILURE: 'Thất bại',
  FAILED: 'Thất bại',
  DENIED: 'Từ chối',
};
const card = 'rounded-2xl border border-slate-200 bg-white shadow-sm';
const input = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100';

const adminAccountsCache = new Map<number, AdminPage<AdminAccount>>();
const adminAuditCache = new Map<number, AdminPage<AuditEvent>>();

export const SystemAdminPage: React.FC<Props> = ({ lang, currentUser, adminSection }) => {
  const l = labels[lang];
  const section: Section = adminSection || 'accounts';
  const [accountsPage, setAccountsPage] = useState<AdminPage<AdminAccount> | null>(() => adminAccountsCache.get(0) || null);
  const [auditPage, setAuditPage] = useState<AdminPage<AuditEvent> | null>(() => adminAuditCache.get(0) || null);
  const [pageIndex, setPageIndex] = useState(0);
  const [selected, setSelected] = useState<AdminAccount | null>(null);
  const [query, setQuery] = useState('');
  const [setting, setSetting] = useState<SystemSetting>({ value: '', revision: 0 });
  const [settingDirty, setSettingDirty] = useState(false);
  const [hasLoadedMaintenance, setHasLoadedMaintenance] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [action, setAction] = useState<{ kind: 'account'; account?: AdminAccount } | null>(null);
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [googleIdToken, setGoogleIdToken] = useState('');
  const cancelVerification = () => {
    if (saving) return;
    setAction(null);
    setPassword('');
    setGoogleIdToken('');
    setReason('');
  };
  const verificationPanel = useModalFocus(Boolean(action), cancelVerification);

  const load = useCallback(async (page = pageIndex) => {
    setError('');
    try {
      if (section === 'accounts') {
        const cached = adminAccountsCache.get(page);
        if (cached) {
          setAccountsPage(cached);
          setLoading(false);
        } else {
          setLoading(true);
        }
        const data = await adminApi.listAccounts(page, 20);
        setAccountsPage(data);
        adminAccountsCache.set(page, data);

        if (data.totalPages > 1) {
          if (page + 1 < data.totalPages && !adminAccountsCache.has(page + 1)) {
            adminApi.listAccounts(page + 1, 20).then(pData => adminAccountsCache.set(page + 1, pData)).catch(() => {});
          }
          if (page - 1 >= 0 && !adminAccountsCache.has(page - 1)) {
            adminApi.listAccounts(page - 1, 20).then(pData => adminAccountsCache.set(page - 1, pData)).catch(() => {});
          }
        }
      } else if (section === 'audit') {
        const cached = adminAuditCache.get(page);
        if (cached) {
          setAuditPage(cached);
          setLoading(false);
        } else {
          setLoading(true);
        }
        const data = await adminApi.listAuditEvents(page, 20);
        setAuditPage(data);
        adminAuditCache.set(page, data);

        if (data.totalPages > 1) {
          if (page + 1 < data.totalPages && !adminAuditCache.has(page + 1)) {
            adminApi.listAuditEvents(page + 1, 20).then(pData => adminAuditCache.set(page + 1, pData)).catch(() => {});
          }
          if (page - 1 >= 0 && !adminAuditCache.has(page - 1)) {
            adminApi.listAuditEvents(page - 1, 20).then(pData => adminAuditCache.set(page - 1, pData)).catch(() => {});
          }
        }
      } else if (section === 'maintenance') {
        if (!hasLoadedMaintenance) {
          setLoading(true);
        }
        try { setSetting(await adminApi.getMaintenanceMessage()); }
        catch (e) { if ((e as Error & { code?: string }).code === 'SETTING_NOT_FOUND') setSetting({ value: '', revision: 0 }); else throw e; }
        setHasLoadedMaintenance(true);
        setSettingDirty(false);
      }
    } catch (e) { setError((e as Error).message || l.error); }
    finally { setLoading(false); }
  }, [section, pageIndex, l.error]);

  useEffect(() => { void load(pageIndex); }, [load, pageIndex]);
  useEffect(() => { setPageIndex(0); setError(''); setNotice(''); }, [section]);
  const filteredAccounts = useMemo(() => (accountsPage?.content || []).filter((account) => `${account.fullName} ${account.email} ${account.accountId}`.toLowerCase().includes(query.toLowerCase())), [accountsPage, query]);
  const currentId = Number(currentUser.id.replace(/^usr_/, ''));

  const startSensitive = (next: NonNullable<typeof action>) => { setAction(next); setReason(''); setPassword(''); setGoogleIdToken(''); setError(''); setNotice(''); };
  const doSensitiveAction = async () => {
    if (!action) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const credential = currentUser.hasPassword ? { password } : { googleIdToken };
      const proof = await adminApi.reauthenticate(credential);
      if (action.kind === 'account' && action.account) {
        const updated = await adminApi.changeAccountStatus(action.account.accountId, action.account.status === 'INACTIVE', reason.trim(), proof.proof);
        adminAccountsCache.clear();
        setSelected(updated); setNotice(l.saved); setAction(null); await load(pageIndex);
      }
    } catch (e) { setError((e as Error).message || l.error); }
    finally { setSaving(false); }
  };

  const accountStatus = (status: AdminAccount['status']) => status === 'ACTIVE' ? l.active : status === 'INACTIVE' ? l.inactive : l.pending;
  const roleLabel = (role: AdminAccount['systemRole']) => lang === 'vi' ? (role === 'ADMIN' ? 'Quản trị viên' : 'Người dùng') : role;
  const auditActionLabel = (value: string) => lang === 'vi' ? (AUDIT_ACTION_VI[value] || value) : value;
  const auditTargetTypeLabel = (value: string) => lang === 'vi' ? (AUDIT_TARGET_TYPE_VI[value] || value) : value;
  const auditTargetIdLabel = (value: string) => lang === 'vi' && value === 'maintenance.message' ? 'Thông báo bảo trì' : (value || '—');
  const auditOutcomeLabel = (value: string) => lang === 'vi' ? (AUDIT_OUTCOME_VI[value] || value) : value;

  return <div className="min-h-full bg-slate-50 px-5 py-7 md:px-8 lg:px-10">
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div><div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.14em] text-sky-700"><ShieldCheck size={15}/>{lang === 'vi' ? 'Khu vực quản trị' : 'Administration'}</div><h1 className="text-2xl font-bold tracking-tight text-slate-950 md:text-3xl">{l.title}</h1><p className="mt-1.5 max-w-2xl text-sm text-slate-500">{l.subtitle}</p></div>
        <button onClick={() => void load(pageIndex)} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={15} className={loading ? 'animate-spin' : ''}/>{l.refresh}</button>
      </div>
      <section className={`${card} min-h-[620px] overflow-hidden`}>
          {error && <div role="alert" className="mx-5 mt-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0"/>{error}</div>}
          {notice && <div role="status" className="mx-5 mt-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><Check size={17}/>{notice}</div>}
          {loading && <div className="absolute sr-only" aria-live="polite">{l.loading}</div>}

          {section === 'accounts' && <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5 md:px-6"><div><h2 className="font-bold text-slate-900">{l.accounts}</h2><p className="mt-1 text-xs text-slate-500">{accountsPage?.totalElements ?? '—'} {l.accountCount}</p></div><label className="relative block w-full sm:w-72"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input className={`${input} pl-9`} placeholder={l.search} value={query} onChange={(e) => setQuery(e.target.value)}/></label></div>
            {loading && !accountsPage ? (
              <div className="p-5 md:p-6">
                <AdminTableSkeleton rows={6} ariaLabel={l.loading} />
              </div>
            ) : (
            <div className="overflow-x-auto"><table className="w-full min-w-[740px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr>{[l.name,l.email,l.role,l.status,l.verified].map((v) => <th key={v} className="px-5 py-3 font-semibold">{v}</th>)}<th className="px-5 py-3"> </th></tr></thead><tbody className="divide-y divide-slate-100">{filteredAccounts.map((a) => <tr key={a.accountId} onClick={() => { setSelected(a); setNotice(''); }} className={`cursor-pointer transition hover:bg-sky-50/50 ${selected?.accountId === a.accountId ? 'bg-sky-50/60' : ''}`}><td className="px-5 py-4"><span className="font-semibold text-slate-800">{a.fullName || '—'}</span><span className="mt-0.5 block text-xs text-slate-400">ID {a.accountId}{a.accountId === currentId ? ` · ${l.self}` : ''}</span></td><td className="px-5 py-4 text-slate-600">{a.email}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${a.systemRole === 'ADMIN' ? 'bg-violet-50 text-violet-700' : 'bg-slate-100 text-slate-600'}`}>{roleLabel(a.systemRole)}</span></td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${a.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{accountStatus(a.status)}</span></td><td className="px-5 py-4 text-slate-600">{a.emailVerified ? l.verifiedYes : l.verifiedNo}</td><td className="px-5 py-4 text-right text-slate-400"><ChevronRight size={16}/></td></tr>)}{!loading && !filteredAccounts.length && <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-400">{l.empty}</td></tr>}</tbody></table></div>
            )}
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-xs text-slate-500"><span>{l.page} {(accountsPage?.number || 0) + 1} {l.of} {Math.max(1, accountsPage?.totalPages || 1)}</span><div className="flex gap-2"><button disabled={!pageIndex} onClick={() => setPageIndex((p) => Math.max(0,p-1))} className="rounded-lg border border-slate-200 p-2 disabled:opacity-40" aria-label={l.previous}><ArrowLeft size={15}/></button><button disabled={!accountsPage || pageIndex + 1 >= accountsPage.totalPages} onClick={() => setPageIndex((p) => p+1)} className="rounded-lg border border-slate-200 p-2 disabled:opacity-40" aria-label={l.next}><ArrowRight size={15}/></button></div></div>
            {selected && <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-5 md:px-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><div className="flex items-center gap-2 text-sm font-bold text-slate-900"><UserRoundCog size={17} className="text-sky-700"/>{l.details}</div><p className="mt-1 text-xs text-slate-500">{selected.fullName} · {selected.email} · ID {selected.accountId}</p></div><button onClick={() => void load(pageIndex)} className="text-xs font-semibold text-sky-700 hover:text-sky-900">{l.refresh}</button></div><div className="mt-4 flex flex-wrap items-center gap-3 text-xs"><span className="rounded-lg bg-white px-3 py-2 text-slate-600">{l.role}: <b className="text-slate-900">{roleLabel(selected.systemRole)}</b></span><span className="rounded-lg bg-white px-3 py-2 text-slate-600">{l.status}: <b className="text-slate-900">{accountStatus(selected.status)}</b></span><button disabled={selected.accountId === currentId || (selected.status !== 'INACTIVE' && selected.status !== 'ACTIVE')} title={selected.accountId === currentId ? l.selfNo : ''} onClick={() => startSensitive({ kind: 'account', account: selected })} className={`ml-auto rounded-xl px-4 py-2.5 font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${selected.status === 'INACTIVE' ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'bg-red-50 text-red-700 hover:bg-red-100'}`}>{selected.status === 'INACTIVE' ? l.reactivate : l.deactivate}</button></div></div>}
          </>}

          {section === 'audit' && <><div className="border-b border-slate-100 px-5 py-5 md:px-6"><h2 className="font-bold text-slate-900">{l.audit}</h2><p className="mt-1 text-xs text-slate-500">{lang === 'vi' ? 'Dữ liệu chỉ đọc ghi nhận các thao tác quản trị hệ thống.' : 'Read-only events from the BE security audit log.'}</p></div>{loading && !auditPage ? (
            <div className="p-5 md:p-6">
              <AdminAuditSkeleton rows={6} ariaLabel={l.loading} />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">{(auditPage?.content || []).map((event) => <article key={event.eventId} className="grid gap-2 px-5 py-4 md:grid-cols-[1.2fr_1.5fr_1fr_1.3fr]"><div><div className="flex items-center gap-2 font-semibold text-slate-800"><ClipboardList size={15} className="text-sky-700"/>{auditActionLabel(event.action)}</div><div className="mt-1 text-xs text-slate-400">{auditTargetTypeLabel(event.targetType)} · {auditTargetIdLabel(event.targetId)}</div></div><div className="text-xs text-slate-600"><span className="text-slate-400">{l.reasonLabel}: </span>{event.reason || '—'}</div><div className="text-xs text-slate-600"><span className="text-slate-400">{l.actor}: </span>{event.actorAccountId}<div className="mt-1">{l.outcome}: {auditOutcomeLabel(event.outcome)}</div></div><time className="text-xs text-slate-500">{formatDateTime(event.occurredAt, lang === 'vi')}</time></article>)}{!loading && !(auditPage?.content.length) && <div className="px-5 py-14 text-center text-sm text-slate-400">{l.auditEmpty}</div>}</div>
          )}<div className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-xs text-slate-500"><span>{l.page} {(auditPage?.number || 0) + 1} {l.of} {Math.max(1,auditPage?.totalPages || 1)}</span><div className="flex gap-2"><button disabled={!pageIndex} onClick={() => setPageIndex((p)=>Math.max(0,p-1))} className="rounded-lg border border-slate-200 p-2 disabled:opacity-40"><ArrowLeft size={15}/></button><button disabled={!auditPage || pageIndex+1>=auditPage.totalPages} onClick={() => setPageIndex((p)=>p+1)} className="rounded-lg border border-slate-200 p-2 disabled:opacity-40"><ArrowRight size={15}/></button></div></div></>}

          {section === 'maintenance' && (loading && !hasLoadedMaintenance ? (
            <div className="max-w-3xl p-5 md:p-7">
              <AdminMaintenanceSkeleton ariaLabel={l.loading} />
            </div>
          ) : (
            <div className="max-w-3xl p-5 md:p-7"><div className="mb-5 flex items-center gap-3"><span className="rounded-xl bg-amber-50 p-3 text-amber-700"><Settings2 size={20}/></span><div><h2 className="font-bold text-slate-900">{l.settingTitle}</h2><p className="mt-1 text-xs text-slate-500">{lang === 'vi' ? `Thông báo bảo trì toàn hệ thống · Phiên bản ${setting.revision}` : `maintenance.message · revision ${setting.revision}`}</p></div></div><label className="mb-2 block text-sm font-semibold text-slate-700">{l.settingTitle}</label><textarea className={`${input} min-h-40 resize-y`} maxLength={1000} value={setting.value} onChange={(e) => { setSetting((v)=>({...v,value:e.target.value})); setSettingDirty(true); }}/><div className="mt-2 flex justify-between text-xs text-slate-400"><span>{l.settingHelp}</span><span>{setting.value.length}/1000</span></div>{hasLoadedMaintenance && !setting.value && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">{l.noSetting}</p>}<button disabled={!settingDirty || !setting.value.trim() || saving} onClick={async()=>{setSaving(true);setError('');setNotice('');try{setSetting(await adminApi.updateMaintenanceMessage(setting));setSettingDirty(false);setNotice(l.saved);}catch(e){const err=e as Error & {code?:string};setError(err.code==='SETTING_REVISION_CONFLICT'?(lang==='vi'?'Cấu hình đã được quản trị viên khác cập nhật. Hãy tải lại trước khi lưu.': 'Another admin updated this setting. Reload before saving.'):err.message||l.error);}finally{setSaving(false);}}} className="mt-5 rounded-xl bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-40">{saving ? l.loading : l.save}</button></div>
          ))}
        </section>
    </div>

    {action && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="sensitive-title" ref={verificationPanel} tabIndex={-1}><div className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"><div className="mb-4 flex items-start gap-3"><span className="rounded-xl bg-amber-50 p-2.5 text-amber-700"><LockKeyhole size={19}/></span><div><h2 id="sensitive-title" className="font-bold text-slate-900">{l.confirmTitle}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{lang==='vi'?'Hệ thống yêu cầu xác nhận lại danh tính. Phiên xác nhận này chỉ dùng một lần và có hiệu lực trong 5 phút.':'BE requires reauthentication. The proof is single-use and expires in 5 minutes.'}</p></div></div>{action.kind === 'account' && <><label className="mb-1.5 block text-xs font-semibold text-slate-600">{l.reason}</label><textarea maxLength={1000} className={`${input} mb-4 min-h-20`} value={reason} onChange={(e)=>setReason(e.target.value)}/></>}{currentUser.hasPassword ? <><label className="mb-1.5 block text-xs font-semibold text-slate-600">{l.password}</label><input type="password" autoComplete="current-password" className={input} value={password} onChange={(e)=>setPassword(e.target.value)}/></> : <><label className="mb-1.5 block text-xs font-semibold text-slate-600">{l.googleToken}</label><textarea className={`${input} min-h-24`} value={googleIdToken} onChange={(e)=>setGoogleIdToken(e.target.value)} placeholder={l.proofGoogle}/></>}<div className="mt-5 flex justify-end gap-2"><button onClick={cancelVerification} disabled={saving} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">{l.cancel}</button><button onClick={()=>void doSensitiveAction()} disabled={saving || (!currentUser.hasPassword ? !googleIdToken.trim() : !password) || (action.kind==='account' && !reason.trim())} className="rounded-xl bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40">{saving ? l.loading : l.verify}</button></div></div></div>}
  </div>;
};
