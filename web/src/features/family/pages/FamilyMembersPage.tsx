import { useModalFocus } from '../../../components/ui/useModalFocus';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  UserRound, UsersRound, UserPlus, Mail, Search, RefreshCw, Pencil, Check, X,
  Trash2, Clock3, ShieldCheck, House, LoaderCircle, LogOut, Send, RotateCw, ScanFace,
  Ban, ChevronDown, ChevronUp,
} from 'lucide-react';
import { HouseDetail, HouseInvitationView, MemberView, houseApi } from '../../../services';
import {
  getCachedFamilyMembers,
  invalidateCachedFamilyMembers,
  prefetchFamilyMembersData,
  prefetchHouseAccessPolicyData,
  prefetchHouseVisitorsData,
  setCachedFamilyMembers,
} from '../../../services/houseDataCaches';
import { REALTIME_EVENT, RealtimeEvent } from '../../../services/realtimeClient';
import { Language } from '../../../types';
import { MemberListSkeleton, ShimmerBlock } from '../../../components/ui/SkeletonShimmer';
import { formatDateOnly } from '../../../utils/dateTime';
import { FaceProfileModal, prefetchFaceProfile } from '../components/FaceProfileModal';
import { FamilyPermissionsTab } from '../components/FamilyPermissionsTab';
import { VisitorPanel } from '../../camera/components/VisitorPanel';

interface FamilyMembersPageProps {
  lang: Language;
  selectedHouse: HouseDetail | null;
  onHouseLeft?: () => void;
  onHouseUpdated?: () => void;
}

interface Notice { type: 'success' | 'error'; text: string }

const formatEmailDeliveryStatus = (status: string, isVi: boolean): string => {
  switch (status.toUpperCase()) {
    case 'SENT':
      return isVi ? 'Đã gửi email mời' : status;
    case 'DELIVERED':
      return isVi ? 'Email đã chuyển tới người nhận' : status;
    case 'PENDING':
      return isVi ? 'Đang chờ gửi email' : status;
    case 'FAILED':
      return isVi ? 'Gửi email thất bại' : status;
    default:
      return isVi ? 'Đang cập nhật trạng thái email' : status;
  }
};

export const FamilyMembersPage: React.FC<FamilyMembersPageProps> = ({ lang, selectedHouse, onHouseLeft, onHouseUpdated }) => {
  const vi = lang === 'vi';
  const houseId = selectedHouse?.house.houseId;
  const isOwner = selectedHouse?.membership.role === 'OWNER';
  const selfMemberId = selectedHouse?.membership.houseMemberId;

  const cached = houseId ? getCachedFamilyMembers(houseId) : undefined;
  const [members, setMembers] = useState<MemberView[]>(() => cached?.members || []);
  const [invitations, setInvitations] = useState<HouseInvitationView[]>(() => cached?.invitations || []);
  const [myInvitations, setMyInvitations] = useState<HouseInvitationView[]>([]);
  const [myInvActionLoadingId, setMyInvActionLoadingId] = useState<number | null>(null);
  const [hasLoadedOnce, setHasLoadedOnce] = useState<boolean>(() => Boolean(cached));
  const [loading, setLoading] = useState<boolean>(() => !cached);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [linkingMember, setLinkingMember] = useState<MemberView | null>(null);
  const [linkingEmail, setLinkingEmail] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<MemberView | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<HouseInvitationView | null>(null);
  const removalPanel = useModalFocus(Boolean(confirmRemove), () => {
    if (!busy) setConfirmRemove(null);
  });
  const revokePanel = useModalFocus(Boolean(confirmRevoke), () => {
    if (!busy) setConfirmRevoke(null);
  });
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [selectedFaceMember, setSelectedFaceMember] = useState<MemberView | null>(null);
  const [showAllMyInvitations, setShowAllMyInvitations] = useState(false);
  const [inviteFilterQuery, setInviteFilterQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'members' | 'visitors' | 'permissions'>('members');

  const copy = {
    eyebrow: vi ? 'KHÔNG GIAN GIA ĐÌNH' : 'FAMILY SPACE',
    title: vi ? 'Thành viên gia đình' : 'Family members',
    subtitle: vi ? 'Quản lý những người đang có quyền truy cập vào ngôi nhà này.' : 'Manage the people who have access to this home.',
    home: vi ? 'Ngôi nhà đang chọn' : 'Selected home',
    members: vi ? 'Thành viên' : 'Members',
    active: vi ? 'đang hoạt động' : 'active',
    add: vi ? 'Thêm người thân' : 'Add family member',
    invite: vi ? 'Mời bằng email' : 'Invite by email',
    search: vi ? 'Tìm theo tên thành viên…' : 'Search members by name…',
    owner: vi ? 'Chủ nhà' : 'Owner',
    member: vi ? 'Thành viên' : 'Member',
    joined: vi ? 'Tham gia' : 'Joined',
    noMembers: vi ? 'Chưa có thành viên nào.' : 'No members yet.',
    noResults: vi ? 'Không tìm thấy thành viên phù hợp.' : 'No matching members found.',
    addProfile: vi ? 'Tạo hồ sơ thành viên' : 'Create member profile',
    addHint: vi ? 'Dành cho người thân chưa có tài khoản đăng nhập.' : 'For family members who do not have a login account yet.',
    name: vi ? 'Tên hiển thị' : 'Display name',
    email: vi ? 'Email người được mời' : 'Invitee email',
    inviteHint: vi ? 'Người nhận sẽ cần tài khoản dùng email này để chấp nhận lời mời.' : 'The invitee needs an account with this email to accept.',
    sendInvite: vi ? 'Gửi lời mời' : 'Send invitation',
    pending: vi ? 'Lời mời đang chờ' : 'Pending invitations',
    emptyInvites: vi ? 'Không có lời mời đang chờ.' : 'No pending invitations.',
    sent: vi ? 'Đã gửi' : 'Sent',
    expires: vi ? 'Hết hạn' : 'Expires',
    resend: vi ? 'Gửi lại' : 'Resend',
    revoke: vi ? 'Thu hồi' : 'Revoke',
    cancel: vi ? 'Hủy' : 'Cancel',
    save: vi ? 'Lưu' : 'Save',
    edit: vi ? 'Đổi tên' : 'Rename',
    remove: vi ? 'Xóa khỏi nhà' : 'Remove from home',
    leave: vi ? 'Rời khỏi nhà này' : 'Leave this home',
    retry: vi ? 'Tải lại' : 'Retry',
    noHouse: vi ? 'Chưa có ngôi nhà được chọn' : 'No home selected',
    noHouseHint: vi ? 'Chọn một ngôi nhà ở thanh trên để xem và quản lý thành viên.' : 'Choose a home in the top bar to manage its members.',
    removeQuestion: vi ? 'Xóa thành viên này khỏi nhà?' : 'Remove this member from the home?',
    leaveQuestion: vi ? 'Bạn sẽ mất quyền truy cập vào ngôi nhà này.' : 'You will lose access to this home.',
    confirm: vi ? 'Xác nhận' : 'Confirm',
    cancelInvite: vi ? 'Thu hồi lời mời này?' : 'Revoke this invitation?',
    loading: vi ? 'Đang tải thành viên…' : 'Loading members…',
  };

  const loadData = useCallback(async () => {
    if (!houseId) return;
    if (!getCachedFamilyMembers(houseId)) {
      setLoading(true);
    }
    setLoadError('');
    try {
      const memberPromise = houseApi.listHouseMembers(houseId, 'ACTIVE', 0, 100);
      const invitationPromise = isOwner
        ? houseApi.listHouseInvitations(houseId, 'PENDING', 0, 100)
        : Promise.resolve({ items: [] as HouseInvitationView[] });
      const myInvPromise = houseApi.listMyInvitations('PENDING', 0, 50).catch(() => ({ items: [] as HouseInvitationView[] }));

      const [memberResult, invitationResult, myInvResult] = await Promise.all([
        memberPromise,
        invitationPromise,
        myInvPromise,
      ]);
      const activeMembers = (memberResult.items || []).filter((member) => member.status === 'ACTIVE');
      const pendingInvites = invitationResult.items || [];
      const pendingMyInvites = myInvResult.items || [];

      setCachedFamilyMembers(houseId, {
        members: activeMembers,
        invitations: pendingInvites,
        cachedAt: Date.now(),
      });
      setMembers(activeMembers);
      setInvitations(pendingInvites);
      setMyInvitations(pendingMyInvites);
      setHasLoadedOnce(true);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : (vi ? 'Không thể tải dữ liệu thành viên.' : 'Could not load member data.'));
    } finally {
      setLoading(false);
    }
  }, [houseId, isOwner, vi]);

  const handleAcceptMyInvitation = async (inv: HouseInvitationView) => {
    setMyInvActionLoadingId(inv.invitationId);
    try {
      await houseApi.acceptInvitation(inv.invitationId);
      setMyInvitations((prev) => prev.filter((item) => item.invitationId !== inv.invitationId));
      setNotice({
        type: 'success',
        text: vi
          ? `Bạn đã tham gia thành công ngôi nhà "${inv.houseName}"!`
          : `Successfully joined "${inv.houseName}"!`,
      });
      onHouseUpdated?.();
      await loadData();
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || (vi ? 'Chấp nhận lời mời thất bại.' : 'Failed to accept invitation.'),
      });
    } finally {
      setMyInvActionLoadingId(null);
    }
  };

  const handleRejectMyInvitation = async (inv: HouseInvitationView) => {
    setMyInvActionLoadingId(inv.invitationId);
    try {
      await houseApi.rejectInvitation(inv.invitationId);
      setMyInvitations((prev) => prev.filter((item) => item.invitationId !== inv.invitationId));
      setNotice({
        type: 'success',
        text: vi
          ? `Đã từ chối lời mời từ ngôi nhà "${inv.houseName}".`
          : `Declined invitation from "${inv.houseName}".`,
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || (vi ? 'Từ chối lời mời thất bại.' : 'Failed to decline invitation.'),
      });
    } finally {
      setMyInvActionLoadingId(null);
    }
  };

  useEffect(() => {
    const entry = houseId ? getCachedFamilyMembers(houseId) : undefined;
    if (houseId && entry) {
      setMembers(entry.members);
      setInvitations(entry.invitations);
      setHasLoadedOnce(true);
    } else {
      setHasLoadedOnce(false);
      setMembers([]);
      setInvitations([]);
    }
    setNotice(null);
    setQuery('');
    void loadData();
  }, [loadData, houseId]);

  // Lắng nghe WebSocket Realtime STOMP topic (/topic/houses/{id}/members)
  // và tự động làm mới khi người dùng quay lại tab (window focus)
  useEffect(() => {
    if (!houseId) return;

    const handleFocus = () => {
      void loadData();
    };
    window.addEventListener('focus', handleFocus);

    const handleRealtime = (e: Event) => {
      const customEvent = e as CustomEvent<RealtimeEvent>;
      const detail = customEvent.detail;
      if (!detail) return;
      if (detail.houseId === houseId && detail.eventType.startsWith('member.') || detail.eventType.startsWith('invitation.')) {
        void loadData();
      }
    };
    window.addEventListener(REALTIME_EVENT, handleRealtime);

    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener(REALTIME_EVENT, handleRealtime);
    };
  }, [loadData, houseId]);

  useEffect(() => {
    if (!houseId || !hasLoadedOnce) return;
    const timer = window.setTimeout(() => {
      if (activeTab !== 'visitors') {
        void prefetchHouseVisitorsData(houseId);
      }
      if (activeTab !== 'permissions') {
        void prefetchHouseAccessPolicyData(houseId);
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [houseId, hasLoadedOnce, activeTab]);

  const visibleMembers = useMemo(() => {
    const value = query.trim().toLocaleLowerCase();
    return value ? members.filter((member) => member.displayName.toLocaleLowerCase().includes(value)) : members;
  }, [members, query]);

  const visiblePendingInvitations = useMemo(() => {
    const q = inviteFilterQuery.trim().toLowerCase();
    return q ? invitations.filter((inv) => inv.invitedEmail.toLowerCase().includes(q)) : invitations;
  }, [invitations, inviteFilterQuery]);

  const runAction = async (key: string, action: () => Promise<void>) => {
    setBusy(key);
    setNotice(null);
    try {
      await action();
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : (vi ? 'Đã xảy ra lỗi. Vui lòng thử lại.' : 'Something went wrong. Please try again.') });
    } finally {
      setBusy(null);
    }
  };

  const handleAddMember = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!houseId || !newName.trim()) return;
    const trimmedName = newName.trim();
    const trimmedEmail = newEmail.trim().toLowerCase();

    await runAction('add', async () => {
      const created = await houseApi.createHouseMember(houseId, { displayName: trimmedName });
      let invited = false;
      if (trimmedEmail) {
        try {
          await houseApi.inviteMember(houseId, {
            email: trimmedEmail,
            targetMemberId: created.houseMemberId,
          });
          invited = true;
        } catch (inviteErr: any) {
          setNotice({
            type: 'error',
            text: inviteErr?.message
              ? (vi ? `Đã tạo hồ sơ "${trimmedName}" nhưng chưa gửi được lời mời liên kết: ${inviteErr.message}` : `Created "${trimmedName}", but invite failed: ${inviteErr.message}`)
              : (vi ? 'Đã tạo hồ sơ nhưng chưa gửi được lời mời liên kết tài khoản.' : 'Profile created, but failed to send link invite.'),
          });
          invalidateCachedFamilyMembers(houseId);
          setNewName('');
          setNewEmail('');
          setShowAddForm(false);
          await loadData();
          return;
        }
      }

      invalidateCachedFamilyMembers(houseId);
      setNewName('');
      setNewEmail('');
      setShowAddForm(false);
      setNotice({
        type: 'success',
        text: invited
          ? (vi ? `Đã thêm hồ sơ "${trimmedName}" và gửi lời mời liên kết tài khoản tới ${trimmedEmail}.` : `Profile "${trimmedName}" created and invite sent to ${trimmedEmail}.`)
          : (vi ? 'Đã thêm thành viên vào gia đình.' : 'Family member added.'),
      });
      await loadData();
    });
  };

  const handleLinkAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!houseId || !linkingMember || !linkingEmail.trim()) return;
    const target = linkingMember;
    const targetEmail = linkingEmail.trim().toLowerCase();

    await runAction(`link-${target.houseMemberId}`, async () => {
      await houseApi.inviteMember(houseId, {
        email: targetEmail,
        targetMemberId: target.houseMemberId,
      });
      invalidateCachedFamilyMembers(houseId);
      setLinkingMember(null);
      setLinkingEmail('');
      setNotice({
        type: 'success',
        text: vi
          ? `Đã gửi lời mời liên kết tài khoản ${targetEmail} cho hồ sơ "${target.displayName}".`
          : `Account link invitation sent to ${targetEmail} for "${target.displayName}".`,
      });
      await loadData();
    });
  };

  const handleInvite = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!houseId || !inviteEmail.trim()) return;
    await runAction('invite', async () => {
      await houseApi.inviteMember(houseId, { email: inviteEmail.trim().toLowerCase() });
      invalidateCachedFamilyMembers(houseId);
      setInviteEmail('');
      setShowInviteForm(false);
      setNotice({ type: 'success', text: vi ? 'Đã gửi lời mời tham gia gia đình.' : 'Invitation sent.' });
      await loadData();
    });
  };

  const handleRename = async (member: MemberView) => {
    if (!houseId || !editingName.trim()) return;
    await runAction(`rename-${member.houseMemberId}`, async () => {
      const updated = await houseApi.renameHouseMember(houseId, member.houseMemberId, editingName.trim());
      setMembers((items) => {
        const next = items.map((item) => item.houseMemberId === updated.houseMemberId ? updated : item);
        const existing = getCachedFamilyMembers(houseId);
        if (existing) setCachedFamilyMembers(houseId, { ...existing, members: next });
        return next;
      });
      setEditingId(null);
      setNotice({ type: 'success', text: vi ? 'Đã cập nhật tên thành viên.' : 'Member name updated.' });
    });
  };

  const handleRemove = async () => {
    if (!houseId || !confirmRemove) return;
    const target = confirmRemove;
    await runAction(`remove-${target.houseMemberId}`, async () => {
      await houseApi.removeHouseMember(houseId, target.houseMemberId);
      setMembers((items) => {
        const next = items.filter((item) => item.houseMemberId !== target.houseMemberId);
        const existing = getCachedFamilyMembers(houseId);
        if (existing) setCachedFamilyMembers(houseId, { ...existing, members: next });
        return next;
      });
      setConfirmRemove(null);
      setNotice({ type: 'success', text: vi ? `Đã xóa ${target.displayName} khỏi nhà.` : `${target.displayName} was removed from the home.` });
    });
  };

  const handleLeave = async () => {
    if (!houseId) return;
    await runAction('leave', async () => {
      await houseApi.leaveHouse(houseId);
      invalidateCachedFamilyMembers(houseId);
      setConfirmLeave(false);
      onHouseLeft?.();
    });
  };

  const handleInvitation = async (invitation: HouseInvitationView, action: 'resend' | 'revoke') => {
    if (!houseId) return;
    await runAction(`${action}-${invitation.invitationId}`, async () => {
      if (action === 'resend') {
        await houseApi.resendInvitationEmail(houseId, invitation.invitationId);
        setNotice({ type: 'success', text: vi ? 'Đã gửi lại email lời mời.' : 'Invitation email resent.' });
      } else {
        await houseApi.revokeInvitation(houseId, invitation.invitationId);
        invalidateCachedFamilyMembers(houseId);
        setConfirmRevoke(null);
        setNotice({ type: 'success', text: vi ? 'Đã thu hồi lời mời.' : 'Invitation revoked.' });
      }
      await loadData();
    });
  };

  const formatDate = (value?: string | null) => formatDateOnly(value, vi);

  if (!selectedHouse) {
    return <section className="min-h-full bg-slate-50 p-6 md:p-10"><div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-sm"><House className="mx-auto mb-4 h-11 w-11 text-blue-500"/><h1 className="text-xl font-bold text-slate-900">{copy.noHouse}</h1><p className="mx-auto mt-2 max-w-md text-sm text-slate-500">{copy.noHouseHint}</p></div></section>;
  }

  return (
    <div className="min-h-full bg-[#f6f8fc] px-4 py-6 md:px-8 md:py-7">
      <div className="mx-auto max-w-6xl">
        <h1 className="sr-only">
          {activeTab === 'members'
            ? (vi ? 'Thành viên & Hồ sơ gia đình' : 'Family Members & Profiles')
            : activeTab === 'visitors'
              ? (vi ? 'Khách thăm & Nhận diện trực tiếp' : 'Visitors & Live Recognition')
              : (vi ? 'Phân quyền & Vai trò truy cập' : 'Access Policy & Member Roles')}
        </h1>

        {/* Sub-Tabs Navigation (Segmented Control) */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-2xl bg-slate-200/80 p-1 shadow-inner self-start shrink-0 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('members')}
              onMouseEnter={() => { if (houseId) void prefetchFamilyMembersData(houseId, Boolean(isOwner)); }}
              onFocus={() => { if (houseId) void prefetchFamilyMembersData(houseId, Boolean(isOwner)); }}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                activeTab === 'members'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UsersRound className="h-4 w-4" />
              <span>{vi ? 'Thành viên & Khuôn mặt' : 'Members & Faces'}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                activeTab === 'members' ? 'bg-blue-100 text-blue-800' : 'bg-slate-300/80 text-slate-700'
              }`}>
                {members.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('visitors')}
              onMouseEnter={() => { if (houseId) void prefetchHouseVisitorsData(houseId); }}
              onFocus={() => { if (houseId) void prefetchHouseVisitorsData(houseId); }}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                activeTab === 'visitors'
                  ? 'bg-white text-sky-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ScanFace className="h-4 w-4" />
              <span>{vi ? 'Khách quen' : 'Visitors'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('permissions')}
              onMouseEnter={() => { if (houseId) void prefetchHouseAccessPolicyData(houseId); }}
              onFocus={() => { if (houseId) void prefetchHouseAccessPolicyData(houseId); }}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                activeTab === 'permissions'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{vi ? 'Phân quyền & Vai trò' : 'Roles & Permissions'}</span>
              {isOwner && (
                <span className="w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white" title={vi ? 'Bạn là Chủ nhà' : 'You are Owner'} />
              )}
            </button>
          </div>
        </div>

        {notice && <div role="status" className={`mb-5 flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${notice.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}><span>{notice.text}</span><button aria-label={vi ? 'Đóng' : 'Dismiss'} onClick={() => setNotice(null)}><X className="h-4 w-4"/></button></div>}

        {/* Banner: Lời mời tham gia ngôi nhà gửi đến tài khoản của bạn (Tối ưu hiển thị lời mời mới nhất, chống tràn trang khi có nhiều lời mời) */}
        {myInvitations.length > 0 && (() => {
          const primaryInv = myInvitations[0];
          const otherInvs = myInvitations.slice(1);
          const inviterDisplay = primaryInv.invitedByEmail || primaryInv.inviterName;

          return (
            <div className="mb-6 overflow-hidden rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50/60 to-amber-50 p-4 sm:p-5 shadow-sm transition">
              {/* Primary / Latest Invitation */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3.5 min-w-0">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/25">
                    <Mail className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800 uppercase tracking-wider">
                        {vi ? 'Lời mời mới nhất' : 'Latest Invitation'}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {vi ? 'Hết hạn:' : 'Expires:'} {formatDate(primaryInv.expiresAt)}
                      </span>
                      {otherInvs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowAllMyInvitations((prev) => !prev)}
                          className="inline-flex items-center gap-1 rounded-full bg-amber-200/90 hover:bg-amber-300 px-2.5 py-0.5 text-[10px] font-bold text-amber-950 transition cursor-pointer"
                        >
                          <span>{vi ? `+${otherInvs.length} lời mời khác` : `+${otherInvs.length} more`}</span>
                          {showAllMyInvitations ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        </button>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-slate-900 leading-snug">
                      {vi ? (
                        <>
                          Bạn có lời mời tham gia ngôi nhà <strong className="text-amber-900 underline decoration-amber-400 decoration-2">{primaryInv.houseName}</strong>
                          {inviterDisplay && <> từ <span className="font-mono text-slate-700 bg-white/80 px-2 py-0.5 rounded-lg border border-amber-200">{inviterDisplay}</span></>}
                        </>
                      ) : (
                        <>
                          You have an invitation to join <strong className="text-amber-900">{primaryInv.houseName}</strong>
                          {inviterDisplay && <> from <span className="font-mono text-slate-700 bg-white/80 px-2 py-0.5 rounded-lg border border-amber-200">{inviterDisplay}</span></>}
                        </>
                      )}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {vi ? 'Sau khi chấp nhận, bạn sẽ có quyền truy cập camera, bản đồ và gửi lệnh tuần tra trong ngôi nhà này.' : 'Once accepted, you will have access to live cameras, maps, and mission dispatch in this home.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => void handleRejectMyInvitation(primaryInv)}
                    disabled={myInvActionLoadingId === primaryInv.invitationId}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 cursor-pointer disabled:opacity-50"
                  >
                    <Ban className="h-3.5 w-3.5 text-rose-500" />
                    <span>{vi ? 'Từ chối' : 'Decline'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleAcceptMyInvitation(primaryInv)}
                    disabled={myInvActionLoadingId === primaryInv.invitationId}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/20 transition hover:from-emerald-700 hover:to-teal-700 cursor-pointer disabled:opacity-50"
                  >
                    {myInvActionLoadingId === primaryInv.invitationId ? (
                      <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    <span>{vi ? 'Chấp nhận' : 'Accept'}</span>
                  </button>
                </div>
              </div>

              {/* Danh sách các lời mời còn lại (chống tràn trang kể cả khi có 100 lời mời) */}
              {showAllMyInvitations && otherInvs.length > 0 && (
                <div className="mt-4 pt-3.5 border-t border-amber-200/90 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-amber-900 font-semibold px-1">
                    <span>{vi ? `Danh sách lời mời đang chờ khác (${otherInvs.length})` : `Other pending invitations (${otherInvs.length})`}</span>
                    <span className="text-[11px] text-amber-800 font-normal">{vi ? 'Cuộn để xem thêm' : 'Scroll for more'}</span>
                  </div>
                  <div className="max-h-72 overflow-y-auto pr-1 space-y-2">
                    {otherInvs.map((inv) => {
                      const otherInviter = inv.invitedByEmail || inv.inviterName;
                      return (
                        <div
                          key={inv.invitationId}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-white/90 border border-amber-200 shadow-2xs hover:bg-white transition"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {inv.houseName}
                              {otherInviter && (
                                <span className="font-normal text-slate-600 ml-1.5 text-[11px]">
                                  ({vi ? 'từ' : 'from'} <span className="font-mono text-slate-700">{otherInviter}</span>)
                                </span>
                              )}
                            </p>
                            <p className="text-[10px] text-slate-500 mt-0.5">
                              {vi ? 'Hết hạn:' : 'Expires:'} {formatDate(inv.expiresAt)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleRejectMyInvitation(inv)}
                              disabled={myInvActionLoadingId === inv.invitationId}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition cursor-pointer disabled:opacity-50"
                            >
                              <Ban className="h-3 w-3 text-rose-500" />
                              <span>{vi ? 'Từ chối' : 'Decline'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleAcceptMyInvitation(inv)}
                              disabled={myInvActionLoadingId === inv.invitationId}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 transition cursor-pointer disabled:opacity-50"
                            >
                              {myInvActionLoadingId === inv.invitationId ? (
                                <LoaderCircle className="h-3 w-3 animate-spin" />
                              ) : (
                                <Check className="h-3 w-3" />
                              )}
                              <span>{vi ? 'Chấp nhận' : 'Accept'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {activeTab === 'permissions' ? (
          houseId ? (
            <FamilyPermissionsTab
              houseId={houseId}
              isOwner={isOwner}
              members={members}
              lang={lang}
            />
          ) : null
        ) : activeTab === 'visitors' ? (
          houseId ? (
            <VisitorPanel
              houseId={houseId}
              isOwner={isOwner}
              vi={vi}
            />
          ) : null
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_350px]">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><UsersRound className="h-5 w-5"/></div><div><h2 className="font-semibold text-slate-900">{copy.members}</h2><p className="text-xs text-slate-500">{!hasLoadedOnce ? <span className="inline-block h-3 w-16 bg-slate-200 rounded animate-pulse align-middle" /> : `${members.length} ${copy.active}`}</p></div></div>
              <div className="flex flex-wrap gap-2">
                {isOwner && <button onClick={() => { setShowAddForm((v) => !v); setShowInviteForm(false); }} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50"><UserPlus className="h-4 w-4 text-blue-600"/>{copy.add}</button>}
                {isOwner && <button onClick={() => { setShowInviteForm((v) => !v); setShowAddForm(false); }} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"><Mail className="h-4 w-4"/>{copy.invite}</button>}
                <button onClick={() => void loadData()} disabled={loading} aria-label={copy.retry} className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}/></button>
              </div>
            </div>

            {(showAddForm || showInviteForm) && <div className="border-b border-blue-100 bg-blue-50/50 p-5">
              {showAddForm ? (
                <form onSubmit={handleAddMember} className="space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{copy.addProfile}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {vi
                        ? 'Tạo hồ sơ người thân trong nhà. Bạn có thể nhập thêm email để kết nối tài khoản ngay, hoặc để trống nếu người thân chưa có tài khoản.'
                        : 'Create a family member profile. You can optionally enter an email to link an account right away.'}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        {copy.name} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        autoFocus
                        required
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        maxLength={100}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        {vi ? 'Email tài khoản (không bắt buộc)' : 'Account Email (optional)'}
                      </label>
                      <input
                        type="email"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={busy === 'add'}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer shadow-xs"
                    >
                      {busy === 'add' ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <UserPlus className="h-4 w-4"/>}
                      {newEmail.trim() ? (vi ? 'Tạo & Gửi lời mời kết nối' : 'Create & Invite') : copy.add}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowAddForm(false); setNewName(''); setNewEmail(''); }}
                      className="rounded-xl px-3 py-2 text-sm text-slate-500 hover:bg-white cursor-pointer"
                    >
                      {copy.cancel}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleInvite} className="space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{copy.invite}</h3>
                    <p className="mt-1 text-xs text-slate-500">{copy.inviteHint}</p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      autoFocus
                      required
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder={copy.email}
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                    />
                    <button
                      disabled={busy === 'invite'}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer shadow-xs"
                    >
                      {busy === 'invite' ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Send className="h-4 w-4"/>}
                      {copy.sendInvite}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowInviteForm(false)}
                      className="rounded-xl px-3 py-2 text-sm text-slate-500 hover:bg-white cursor-pointer"
                    >
                      {copy.cancel}
                    </button>
                  </div>
                </form>
              )}
            </div>}

            <div className="border-b border-slate-100 p-4"><div className="relative max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={copy.search} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-400 focus:bg-white"/></div></div>

            {!hasLoadedOnce ? (
              <MemberListSkeleton rows={3} ariaLabel={copy.loading} />
            ) : loadError ? (
              <div className="m-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                <p>{loadError}</p>
                <button onClick={() => void loadData()} className="mt-3 inline-flex items-center gap-2 font-semibold"><RefreshCw className="h-3.5 w-3.5"/>{copy.retry}</button>
              </div>
            ) : visibleMembers.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <UserRound className="mx-auto h-9 w-9 text-slate-300"/>
                <p className="mt-3 text-sm font-medium text-slate-700">{query ? copy.noResults : copy.noMembers}</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {visibleMembers.map((member) => {
                const isSelf = member.houseMemberId === selfMemberId;
                const canEdit = isOwner || isSelf;
                const canRemove = isOwner && member.role !== 'OWNER';
                const isEditing = editingId === member.houseMemberId;
                const hasAccount = Boolean(member.accountId);
                const pendingInvite = invitations.find(
                  (inv) => inv.targetMemberId === member.houseMemberId && inv.status === 'PENDING'
                );

                return <article key={member.houseMemberId} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/70">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${member.role === 'OWNER' ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-600'}`}>
                      <UserRound className="h-5 w-5"/>
                    </div>
                    <div className="min-w-0">
                      {isEditing ? (
                        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void handleRename(member); }}>
                          <input autoFocus required value={editingName} onChange={(e) => setEditingName(e.target.value)} className="w-48 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-blue-500"/>
                          <button disabled={busy === `rename-${member.houseMemberId}`} aria-label={copy.save} className="rounded-lg bg-blue-600 p-2 text-white cursor-pointer"><Check className="h-4 w-4"/></button>
                          <button type="button" aria-label={copy.cancel} onClick={() => setEditingId(null)} className="rounded-lg border border-slate-200 p-2 text-slate-500 cursor-pointer"><X className="h-4 w-4"/></button>
                        </form>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-semibold text-slate-900">{member.displayName}</p>
                            {isSelf && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">{vi ? 'Bạn' : 'You'}</span>}
                            
                            {/* Trạng thái tài khoản */}
                            {member.role === 'OWNER' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">
                                <ShieldCheck className="h-3 w-3 text-amber-600" />
                                {copy.owner}
                              </span>
                            ) : hasAccount ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200" title={vi ? 'Tài khoản đã liên kết' : 'Linked account'}>
                                <Check className="h-3 w-3 text-emerald-600" />
                                {vi ? 'Đã có tài khoản' : 'Account linked'}
                              </span>
                            ) : pendingInvite ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-200" title={pendingInvite.invitedEmail}>
                                <Clock3 className="h-3 w-3 text-indigo-500" />
                                {vi ? `Đã mời: ${pendingInvite.invitedEmail}` : `Invited: ${pendingInvite.invitedEmail}`}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                                {vi ? 'Chưa liên kết tài khoản' : 'No account'}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                            <span className={`inline-flex items-center gap-1 ${member.role === 'OWNER' ? 'text-amber-700' : ''}`}>
                              {member.role === 'OWNER' ? <ShieldCheck className="h-3.5 w-3.5"/> : <UserRound className="h-3.5 w-3.5"/>}
                              {member.role === 'OWNER' ? copy.owner : copy.member}
                            </span>
                            {member.joinedAt && <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5"/>{copy.joined} {formatDate(member.joinedAt)}</span>}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-1.5 self-end sm:self-auto">
                      {/* Nút gửi lời mời liên kết tài khoản cho hồ sơ chưa có tài khoản */}
                      {isOwner && !hasAccount && !pendingInvite && (
                        <button
                          type="button"
                          title={vi ? 'Gửi lời mời liên kết tài khoản email cho hồ sơ này' : 'Send invitation to link email account'}
                          onClick={() => { setLinkingMember(member); setLinkingEmail(''); }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-xs font-semibold text-blue-700 shadow-2xs transition hover:bg-blue-100 hover:border-blue-300 cursor-pointer"
                        >
                          <Mail className="h-3.5 w-3.5 text-blue-600" />
                          <span>{vi ? 'Liên kết Email' : 'Link Account'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        title={vi ? 'Quản lý hồ sơ khuôn mặt' : 'Manage face profile'}
                        onClick={() => setSelectedFaceMember(member)}
                        onMouseEnter={() => {
                          if (houseId) void prefetchFaceProfile(houseId, member.houseMemberId);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-indigo-600 cursor-pointer"
                      >
                        <ScanFace className="h-3.5 w-3.5 text-indigo-500" />
                        <span>{vi ? 'Khuôn mặt' : 'Face'}</span>
                      </button>
                      {canEdit && <button title={copy.edit} onClick={() => { setEditingId(member.houseMemberId); setEditingName(member.displayName); }} className="rounded-lg p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"><Pencil className="h-4 w-4"/></button>}
                      {canRemove && <button title={copy.remove} onClick={() => setConfirmRemove(member)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"><Trash2 className="h-4 w-4"/></button>}
                    </div>
                  )}
                </article>;
              })}
            </div>
          )}
          </section>

          <aside className="space-y-5">
            {isOwner && (
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 p-5">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">{copy.pending}</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {!hasLoadedOnce ? (
                        <span className="inline-block h-3 w-12 bg-slate-200 rounded animate-pulse align-middle" />
                      ) : (
                        `${invitations.length} ${vi ? 'lời mời' : 'invitations'}`
                      )}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                    <Mail className="h-4 w-4" />
                  </span>
                </div>

                {invitations.length > 4 && (
                  <div className="border-b border-slate-100 bg-slate-50/60 p-2.5">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={inviteFilterQuery}
                        onChange={(e) => setInviteFilterQuery(e.target.value)}
                        placeholder={vi ? 'Tìm theo email...' : 'Search email...'}
                        className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-blue-400"
                      />
                    </div>
                  </div>
                )}

                {invitations.length === 0 ? (
                  !hasLoadedOnce ? (
                    <div className="p-4 space-y-3" role="status" aria-label={copy.loading}>
                      <ShimmerBlock className="h-14 rounded-xl" />
                      <ShimmerBlock className="h-14 rounded-xl" />
                    </div>
                  ) : (
                    <p className="px-5 py-8 text-center text-xs text-slate-500">{copy.emptyInvites}</p>
                  )
                ) : visiblePendingInvitations.length === 0 ? (
                  <p className="px-5 py-6 text-center text-xs text-slate-400">
                    {vi ? 'Không tìm thấy lời mời phù hợp.' : 'No matching invitations found.'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto pr-0.5">
                    {visiblePendingInvitations.map((invitation) => {
                      const linkedMember = invitation.targetMemberId
                        ? members.find((m) => m.houseMemberId === invitation.targetMemberId)
                        : null;

                      return (
                        <div key={invitation.invitationId} className="p-4 hover:bg-slate-50/60 transition">
                          <p className="truncate text-sm font-medium text-slate-800" title={invitation.invitedEmail}>
                            {invitation.invitedEmail}
                          </p>
                          {linkedMember && (
                            <p className="mt-0.5 text-[11px] font-semibold text-blue-600">
                              {vi ? `→ Hồ sơ: ${linkedMember.displayName}` : `→ Profile: ${linkedMember.displayName}`}
                            </p>
                          )}
                          <p className="mt-1 text-[11px] text-slate-500">
                            {copy.expires} {formatDate(invitation.expiresAt)}
                          </p>
                          {invitation.emailDeliveryStatus && (
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {formatEmailDeliveryStatus(invitation.emailDeliveryStatus, vi)}
                            </p>
                          )}
                          <div className="mt-3 flex gap-2">
                            <button
                              disabled={busy === `resend-${invitation.invitationId}`}
                              onClick={() => void handleInvitation(invitation, 'resend')}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 cursor-pointer shadow-2xs"
                            >
                              <RotateCw className="h-3.5 w-3.5" />
                              {copy.resend}
                            </button>
                            <button
                              disabled={busy === `revoke-${invitation.invitationId}`}
                              onClick={() => setConfirmRevoke(invitation)}
                              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              {copy.revoke}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
            {selectedHouse.membership.role === 'MEMBER' && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-sm font-semibold text-slate-900">{copy.leave}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{vi ? 'Thao tác này sẽ gỡ quyền truy cập của bạn khỏi ngôi nhà.' : 'This removes your access to this home.'}</p>{confirmLeave ? <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3"><p className="text-xs text-amber-800">{copy.leaveQuestion}</p><div className="mt-3 flex gap-2"><button onClick={() => void handleLeave()} disabled={busy === 'leave'} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white">{busy === 'leave' ? '…' : copy.confirm}</button><button onClick={() => setConfirmLeave(false)} className="rounded-lg px-3 py-2 text-xs text-slate-600">{copy.cancel}</button></div></div> : <button onClick={() => setConfirmLeave(true)} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"><LogOut className="h-4 w-4"/>{copy.leave}</button>}</section>}
            <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4"><div className="flex gap-3"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600"/><p className="text-xs leading-5 text-blue-900">{vi ? 'Hồ sơ người thân chỉ là thông tin trong nhà. Để thành viên đăng nhập từ tài khoản riêng, hãy gửi lời mời bằng email.' : 'A family profile is only a household record. To give someone account access, send an email invitation.'}</p></div></div>
          </aside>
        </div>
      )}

        {/* Modal liên kết tài khoản cho hồ sơ người thân */}
        {linkingMember && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 p-4"
            role="presentation"
            onMouseDown={(event) => { if (event.target === event.currentTarget) setLinkingMember(null); }}
          >
            <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <Mail className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-slate-900">
                {vi ? `Liên kết tài khoản cho "${linkingMember.displayName}"` : `Link account for "${linkingMember.displayName}"`}
              </h2>
              <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                {vi
                  ? 'Gửi lời mời tham gia qua email. Khi người thân chấp nhận lời mời, tài khoản đăng nhập của họ sẽ được liên kết trực tiếp vào hồ sơ này (giữ nguyên dữ liệu khuôn mặt và quyền hạn).'
                  : 'Send an email invitation. When accepted, their login account will link to this profile while preserving face profile data and permissions.'}
              </p>

              <form onSubmit={handleLinkAccount} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {vi ? 'Email người nhận' : 'Recipient Email'} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    autoFocus
                    required
                    type="email"
                    value={linkingEmail}
                    onChange={(e) => setLinkingEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => { setLinkingMember(null); setLinkingEmail(''); }}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    {copy.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={busy === `link-${linkingMember.houseMemberId}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer shadow-xs"
                  >
                    {busy === `link-${linkingMember.houseMemberId}` ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span>{vi ? 'Gửi lời mời liên kết' : 'Send link invite'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {confirmRemove && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/35 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmRemove(null); }}><div ref={removalPanel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="remove-member-title" className="w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto outline-none [overflow-wrap:anywhere] rounded-2xl bg-white p-6 shadow-2xl"><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600"><Trash2 className="h-5 w-5"/></div><h2 id="remove-member-title" className="font-semibold text-slate-900">{copy.removeQuestion}</h2><p className="mt-2 text-sm text-slate-500">{confirmRemove.displayName}</p><div className="mt-6 flex justify-end gap-2"><button onClick={() => setConfirmRemove(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600">{copy.cancel}</button><button onClick={() => void handleRemove()} disabled={busy === `remove-${confirmRemove.houseMemberId}`} className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy === `remove-${confirmRemove.houseMemberId}` ? '…' : copy.confirm}</button></div></div></div>}
        {confirmRevoke && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/35 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmRevoke(null); }}><div ref={revokePanel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="revoke-invitation-title" className="w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto outline-none [overflow-wrap:anywhere] rounded-2xl bg-white p-6 shadow-2xl"><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-600"><Mail className="h-5 w-5"/></div><h2 id="revoke-invitation-title" className="font-semibold text-slate-900">{copy.cancelInvite}</h2><p className="mt-2 text-sm text-slate-500">{confirmRevoke.invitedEmail}</p><div className="mt-6 flex justify-end gap-2"><button onClick={() => setConfirmRevoke(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600">{copy.cancel}</button><button onClick={() => void handleInvitation(confirmRevoke, 'revoke')} disabled={busy === `revoke-${confirmRevoke.invitationId}`} className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy === `revoke-${confirmRevoke.invitationId}` ? '…' : copy.confirm}</button></div></div></div>}

        {/* Face Profile Management Modal */}
        {houseId && (
          <FaceProfileModal
            isOpen={!!selectedFaceMember}
            onClose={() => setSelectedFaceMember(null)}
            houseId={houseId}
            member={selectedFaceMember}
            isOwner={isOwner}
            isSelf={selectedFaceMember?.houseMemberId === selfMemberId}
            lang={lang}
          />
        )}
      </div>
    </div>
  );
};
