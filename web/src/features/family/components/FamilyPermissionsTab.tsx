import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Gamepad2,
  History,
  Image as ImageIcon,
  Info,
  LoaderCircle,
  MessageSquareText,
  Navigation,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  Video,
} from 'lucide-react';
import {
  HouseAccessPolicy,
  MemberPermissionUpdateRequest,
  MemberPermissionView,
  MemberView,
  houseApi,
} from '../../../services';
import {
  getCachedHouseAccessPolicy,
  getCachedMemberPermissions,
  setCachedHouseAccessPolicy,
  setCachedMemberPermissions,
} from '../../../services/houseDataCaches';
import { Language } from '../../../types';
import { PermissionsSkeleton } from '../../../components/ui/SkeletonShimmer';

interface FamilyPermissionsTabProps {
  houseId: number;
  isOwner: boolean;
  members: MemberView[];
  lang: Language;
}

type PermissionFlagKey = keyof Omit<MemberPermissionUpdateRequest, 'revision'>;

interface PermissionItemDef {
  key: PermissionFlagKey;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface PermissionGroupDef {
  id: 'monitoring' | 'control' | 'management';
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  accent: 'sky' | 'indigo' | 'amber';
  items: PermissionItemDef[];
}

const PERMISSION_KEYS: PermissionFlagKey[] = [
  'liveViewEnabled',
  'historyEnabled',
  'mediaEnabled',
  'teleopEnabled',
  'missionRunEnabled',
  'robotCommandEnabled',
  'workflowManageEnabled',
];

const PERMISSION_GROUPS: PermissionGroupDef[] = [
  {
    id: 'monitoring',
    titleVi: 'Giám sát (Xem)',
    titleEn: 'Monitoring (Read)',
    subtitleVi: 'Theo dõi hình ảnh trực tiếp, lịch sử sự cố và thư viện bằng chứng.',
    subtitleEn: 'Watch live camera streams, incident history, and saved media.',
    accent: 'sky',
    items: [
      {
        key: 'liveViewEnabled',
        titleVi: 'Xem Camera trực tiếp',
        titleEn: 'Live Camera View',
        descVi: 'Xem luồng hình ảnh trực tiếp từ camera của robot.',
        descEn: 'Stream live video feed directly from the robot camera.',
        icon: Video,
      },
      {
        key: 'historyEnabled',
        titleVi: 'Cảnh báo & Nhật ký',
        titleEn: 'Alerts & Activity History',
        descVi: 'Xem cảnh báo sự cố, lịch sử nhiệm vụ, lịch sử nhận diện và nhận thông báo cảnh báo.',
        descEn: 'View security alerts, mission logs, recognition events, and receive alert notifications.',
        icon: History,
      },
      {
        key: 'mediaEnabled',
        titleVi: 'Thư viện Ảnh & Video',
        titleEn: 'Photo & Video Gallery',
        descVi: 'Xem và tải ảnh bằng chứng sự cố, ảnh chụp và video tuần tra.',
        descEn: 'Browse and download incident snapshots and patrol video clips.',
        icon: ImageIcon,
      },
    ],
  },
  {
    id: 'control',
    titleVi: 'Điều khiển Robot',
    titleEn: 'Robot Control',
    subtitleVi: 'Cho phép vận hành di chuyển, kích hoạt nhiệm vụ hoặc ra lệnh từ xa.',
    subtitleEn: 'Operate manual movement, trigger missions, or send commands to the robot.',
    accent: 'indigo',
    items: [
      {
        key: 'teleopEnabled',
        titleVi: 'Lái Robot thủ công',
        titleEn: 'Manual Driving & E-Stop',
        descVi: 'Điều khiển di chuyển robot trực tiếp bằng phím/joystick và dừng khẩn cấp.',
        descEn: 'Steer the robot manually with controls/joystick and trigger emergency stop.',
        icon: Gamepad2,
      },
      {
        key: 'missionRunEnabled',
        titleVi: 'Chạy Nhiệm vụ & Gọi Robot',
        titleEn: 'Run Missions & Direct Go-To',
        descVi: 'Tạo, chạy, hủy nhiệm vụ thủ công và gọi robot di chuyển tới điểm trên bản đồ.',
        descEn: 'Create, start, or cancel manual missions and send the robot to a point on the map.',
        icon: Navigation,
      },
      {
        key: 'robotCommandEnabled',
        titleVi: 'Ra lệnh cho Robot',
        titleEn: 'Voice & Assistant Commands',
        descVi: 'Dùng trợ lý AI và lệnh giọng nói/văn bản để ra lệnh cho robot.',
        descEn: 'Use the AI assistant and voice or text commands to instruct the robot.',
        icon: MessageSquareText,
      },
    ],
  },
  {
    id: 'management',
    titleVi: 'Quản trị nhẹ',
    titleEn: 'Light Management',
    subtitleVi: 'Thiết lập quy trình tự động và lịch tuần tra định kỳ.',
    subtitleEn: 'Configure reusable patrol workflows and automated schedules.',
    accent: 'amber',
    items: [
      {
        key: 'workflowManageEnabled',
        titleVi: 'Quản lý Quy trình & Lịch trình',
        titleEn: 'Workflow & Schedule Management',
        descVi: 'Tạo, sửa, kích hoạt quy trình tuần tra và bật/tắt/tạo lịch trình tự động.',
        descEn: 'Create, edit, activate patrol workflows and create or toggle automated schedules.',
        icon: CalendarClock,
      },
    ],
  },
];

function toUpdatePayload(view: MemberPermissionView): MemberPermissionUpdateRequest {
  return {
    liveViewEnabled: view.liveViewEnabled,
    historyEnabled: view.historyEnabled,
    mediaEnabled: view.mediaEnabled,
    teleopEnabled: view.teleopEnabled,
    missionRunEnabled: view.missionRunEnabled,
    robotCommandEnabled: view.robotCommandEnabled,
    workflowManageEnabled: view.workflowManageEnabled,
    revision: view.revision,
  };
}

function countEnabled(flags: Record<PermissionFlagKey, boolean>): number {
  return PERMISSION_KEYS.reduce((total, key) => total + (flags[key] ? 1 : 0), 0);
}

function isMemberDraftDirty(
  original: MemberPermissionView,
  draft?: MemberPermissionUpdateRequest
): boolean {
  if (!draft) return false;
  return PERMISSION_KEYS.some((key) => original[key] !== draft[key]);
}

function initialLetters(name: string): string {
  const parts = (name || '?').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const FamilyPermissionsTab: React.FC<FamilyPermissionsTabProps> = ({
  houseId,
  isOwner,
  members,
  lang,
}) => {
  const isVI = lang === 'vi';

  const cachedDefaults = houseId ? getCachedHouseAccessPolicy(houseId) : undefined;
  const cachedPerms = houseId ? getCachedMemberPermissions(houseId) : undefined;

  // Owner master-detail state
  const [memberPerms, setMemberPerms] = useState<MemberPermissionView[]>(
    () => (isOwner ? cachedPerms?.items ?? [] : [])
  );
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, MemberPermissionUpdateRequest>>({});
  const [searchQuery, setSearchQuery] = useState('');

  // House defaults (fallback for new members without custom rows)
  const [defaultPolicy, setDefaultPolicy] = useState<HouseAccessPolicy | null>(
    () => cachedDefaults?.policy ?? null
  );
  const [initialDefaultPolicy, setInitialDefaultPolicy] = useState<HouseAccessPolicy | null>(
    () => cachedDefaults?.policy ?? null
  );
  const [showDefaultsCard, setShowDefaultsCard] = useState(false);

  // Member read-only self view state
  const [myPermissions, setMyPermissions] = useState<MemberPermissionView | null>(null);

  const [loading, setLoading] = useState<boolean>(() =>
    isOwner ? !(cachedPerms && cachedDefaults) : true
  );
  const [savingMember, setSavingMember] = useState(false);
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = useCallback(
    async (silent = false) => {
      if (!houseId) return;
      if (!silent) setLoading(true);
      setError(null);

      try {
        if (isOwner) {
          const [permsList, policyData] = await Promise.all([
            houseApi.listMemberPermissions(houseId),
            houseApi.getAccessPolicy(houseId),
          ]);
          setMemberPerms(permsList);
          setCachedMemberPermissions(houseId, { items: permsList, cachedAt: Date.now() });
          setDefaultPolicy(policyData);
          setInitialDefaultPolicy(policyData);
          setCachedHouseAccessPolicy(houseId, { policy: policyData, cachedAt: Date.now() });
        } else {
          const mine = await houseApi.getMyMemberPermissions(houseId);
          setMyPermissions(mine);
        }
      } catch (err: any) {
        setError(
          err?.message ||
            (isVI
              ? 'Không thể tải cấu hình phân quyền.'
              : 'Failed to load functional permissions.')
        );
      } finally {
        setLoading(false);
      }
    },
    [houseId, isOwner, isVI]
  );

  useEffect(() => {
    if (!houseId) return;
    setDrafts({});
    setSearchQuery('');
    setSuccessMsg(null);
    setError(null);

    if (isOwner) {
      const pEntry = getCachedHouseAccessPolicy(houseId);
      const mEntry = getCachedMemberPermissions(houseId);
      if (pEntry && mEntry) {
        setDefaultPolicy(pEntry.policy);
        setInitialDefaultPolicy(pEntry.policy);
        setMemberPerms(mEntry.items);
        setLoading(false);
        if (Date.now() - Math.min(pEntry.cachedAt, mEntry.cachedAt) >= 30_000) {
          void loadData(true);
        }
        return;
      }
    }
    void loadData(false);
  }, [houseId, isOwner, loadData]);

  // Keep selectedMemberId valid and auto-pick first regular member
  useEffect(() => {
    if (!isOwner) return;
    if (memberPerms.length === 0) {
      setSelectedMemberId(null);
      return;
    }
    const regular = memberPerms.filter((m) => m.role !== 'OWNER');
    const stillExists =
      selectedMemberId != null &&
      memberPerms.some((m) => m.houseMemberId === selectedMemberId);
    if (!stillExists) {
      setSelectedMemberId(
        regular.length > 0 ? regular[0].houseMemberId : memberPerms[0].houseMemberId
      );
    }
  }, [isOwner, memberPerms, selectedMemberId]);

  const ownerList = useMemo(
    () => memberPerms.filter((m) => m.role === 'OWNER'),
    [memberPerms]
  );
  const regularList = useMemo(
    () => memberPerms.filter((m) => m.role !== 'OWNER'),
    [memberPerms]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredRegularList = useMemo(() => {
    if (!normalizedQuery) return regularList;
    return regularList.filter(
      (m) =>
        m.displayName.toLowerCase().includes(normalizedQuery) ||
        (m.email && m.email.toLowerCase().includes(normalizedQuery))
    );
  }, [regularList, normalizedQuery]);

  const filteredOwnerList = useMemo(() => {
    if (!normalizedQuery) return ownerList;
    return ownerList.filter(
      (m) =>
        m.displayName.toLowerCase().includes(normalizedQuery) ||
        (m.email && m.email.toLowerCase().includes(normalizedQuery))
    );
  }, [ownerList, normalizedQuery]);

  const selectedOriginal = useMemo(
    () => memberPerms.find((m) => m.houseMemberId === selectedMemberId) ?? null,
    [memberPerms, selectedMemberId]
  );

  const selectedDraft = selectedOriginal
    ? drafts[selectedOriginal.houseMemberId] ?? toUpdatePayload(selectedOriginal)
    : null;

  const selectedDirty =
    selectedOriginal != null &&
    isMemberDraftDirty(selectedOriginal, drafts[selectedOriginal.houseMemberId]);

  const isDefaultsDirty = Boolean(
    defaultPolicy &&
      initialDefaultPolicy &&
      (defaultPolicy.memberLiveViewEnabled !== initialDefaultPolicy.memberLiveViewEnabled ||
        defaultPolicy.memberHistoryEnabled !== initialDefaultPolicy.memberHistoryEnabled ||
        defaultPolicy.memberMediaEnabled !== initialDefaultPolicy.memberMediaEnabled)
  );

  const updateDraftForMember = (
    original: MemberPermissionView,
    updater: (current: MemberPermissionUpdateRequest) => MemberPermissionUpdateRequest
  ) => {
    if (!isOwner || original.role === 'OWNER') return;
    setSuccessMsg(null);
    setError(null);
    setDrafts((prev) => {
      const current = prev[original.houseMemberId] ?? toUpdatePayload(original);
      const next = updater({ ...current, revision: original.revision });
      if (!isMemberDraftDirty(original, next)) {
        const clone = { ...prev };
        delete clone[original.houseMemberId];
        return clone;
      }
      return { ...prev, [original.houseMemberId]: next };
    });
  };

  const handleToggleMemberPermission = (key: PermissionFlagKey) => {
    if (!selectedOriginal) return;
    updateDraftForMember(selectedOriginal, (curr) => ({ ...curr, [key]: !curr[key] }));
  };

  const applyPreset = (preset: 'monitor' | 'monitor_control' | 'all_on' | 'all_off') => {
    if (!selectedOriginal) return;
    updateDraftForMember(selectedOriginal, (curr) => {
      switch (preset) {
        case 'monitor':
          return {
            ...curr,
            liveViewEnabled: true,
            historyEnabled: true,
            mediaEnabled: true,
            teleopEnabled: false,
            missionRunEnabled: false,
            robotCommandEnabled: false,
            workflowManageEnabled: false,
          };
        case 'monitor_control':
          return {
            ...curr,
            liveViewEnabled: true,
            historyEnabled: true,
            mediaEnabled: true,
            teleopEnabled: true,
            missionRunEnabled: true,
            robotCommandEnabled: true,
            workflowManageEnabled: false,
          };
        case 'all_on':
          return {
            ...curr,
            liveViewEnabled: true,
            historyEnabled: true,
            mediaEnabled: true,
            teleopEnabled: true,
            missionRunEnabled: true,
            robotCommandEnabled: true,
            workflowManageEnabled: true,
          };
        case 'all_off':
          return {
            ...curr,
            liveViewEnabled: false,
            historyEnabled: false,
            mediaEnabled: false,
            teleopEnabled: false,
            missionRunEnabled: false,
            robotCommandEnabled: false,
            workflowManageEnabled: false,
          };
      }
    });
  };

  const handleResetMemberDraft = () => {
    if (!selectedOriginal) return;
    setDrafts((prev) => {
      const clone = { ...prev };
      delete clone[selectedOriginal.houseMemberId];
      return clone;
    });
    setSuccessMsg(null);
    setError(null);
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !selectedOriginal || !selectedDraft || selectedOriginal.role === 'OWNER') return;

    setSavingMember(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const updated = await houseApi.updateMemberPermissions(
        houseId,
        selectedOriginal.houseMemberId,
        { ...selectedDraft, revision: selectedOriginal.revision }
      );
      setMemberPerms((prev) => {
        const next = prev.map((m) =>
          m.houseMemberId === updated.houseMemberId ? updated : m
        );
        setCachedMemberPermissions(houseId, { items: next, cachedAt: Date.now() });
        return next;
      });
      setDrafts((prev) => {
        const clone = { ...prev };
        delete clone[updated.houseMemberId];
        return clone;
      });
      setSuccessMsg(
        isVI
          ? `Đã lưu phân quyền cho ${updated.displayName}.`
          : `Saved permissions for ${updated.displayName}.`
      );
    } catch (err: any) {
      const msg =
        err?.message ||
        (isVI ? 'Lưu phân quyền thất bại.' : 'Failed to save member permissions.');
      setError(msg);
      if (msg.includes('phiên khác') || msg.toLowerCase().includes('revision')) {
        setDrafts((prev) => {
          const clone = { ...prev };
          delete clone[selectedOriginal.houseMemberId];
          return clone;
        });
        void loadData(false);
      }
    } finally {
      setSavingMember(false);
    }
  };

  const handleSaveDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !defaultPolicy) return;
    setSavingDefaults(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await houseApi.updateAccessPolicy(houseId, defaultPolicy);
      setDefaultPolicy(updated);
      setInitialDefaultPolicy(updated);
      setCachedHouseAccessPolicy(houseId, { policy: updated, cachedAt: Date.now() });
      setSuccessMsg(
        isVI
          ? 'Đã cập nhật quyền mặc định cho thành viên mới.'
          : 'Updated default privileges for new members.'
      );
      void loadData(true);
    } catch (err: any) {
      setError(
        err?.message ||
          (isVI ? 'Lưu quyền mặc định thất bại.' : 'Failed to update default policy.')
      );
      void loadData(false);
    } finally {
      setSavingDefaults(false);
    }
  };

  const accentBadge = (accent: PermissionGroupDef['accent']) => {
    switch (accent) {
      case 'sky':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      case 'indigo':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'amber':
        return 'bg-amber-50 text-amber-700 border-amber-200';
    }
  };

  const iconAccent = (accent: PermissionGroupDef['accent'], enabled: boolean) => {
    if (!enabled) return 'bg-slate-100 text-slate-400';
    switch (accent) {
      case 'sky':
        return 'bg-sky-50 text-sky-600';
      case 'indigo':
        return 'bg-indigo-50 text-indigo-600';
      case 'amber':
        return 'bg-amber-50 text-amber-600';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-md shadow-indigo-500/20">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {isVI ? 'Phân quyền chức năng theo thành viên' : 'Member Functional Permissions'}
              </h2>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed max-w-2xl">
                {isOwner
                  ? isVI
                    ? 'Cấp hoặc thu hồi riêng 7 nhóm chức năng (giám sát, điều khiển robot, quản lý quy trình) cho từng thành viên trong ngôi nhà.'
                    : 'Grant or revoke 7 functional capabilities individually for each member across monitoring, robot control, and workflow scheduling.'
                  : isVI
                    ? 'Xem các quyền chức năng hiện tại mà Chủ nhà đã cấp cho tài khoản của bạn trong ngôi nhà này.'
                    : 'View the functional permissions currently granted to your account in this home.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadData(false)}
            disabled={loading}
            className="inline-flex items-center gap-2 self-start sm:self-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isVI ? 'Tải lại' : 'Refresh'}</span>
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="font-semibold text-rose-800 hover:underline cursor-pointer"
            >
              {isVI ? 'Đóng' : 'Dismiss'}
            </button>
          </div>
        )}

        {successMsg && (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      {/* Non-owner read-only self view */}
      {!isOwner ? (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-slate-100 p-5 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {isVI ? 'Quyền truy cập của bạn' : 'Your Active Permissions'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {isVI
                  ? 'Chỉ Chủ nhà mới có quyền bật hoặc tắt các chức năng này.'
                  : 'Only the home owner can turn these capabilities on or off.'}
              </p>
            </div>
            {myPermissions && (
              <span className="rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-bold text-blue-700">
                {countEnabled(myPermissions)}/7 {isVI ? 'quyền đang bật' : 'enabled'}
              </span>
            )}
          </div>

          {loading ? (
            <PermissionsSkeleton
              rows={4}
              ariaLabel={isVI ? 'Đang tải quyền của bạn…' : 'Loading your permissions…'}
            />
          ) : !myPermissions ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {isVI ? 'Chưa có dữ liệu phân quyền.' : 'Permission information unavailable.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {PERMISSION_GROUPS.map((group) => (
                <div key={group.id} className="p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${accentBadge(group.accent)}`}
                    >
                      {isVI ? group.titleVi : group.titleEn}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const enabled = myPermissions[item.key];
                      return (
                        <div
                          key={item.key}
                          className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                            enabled
                              ? 'border-emerald-200/80 bg-emerald-50/30'
                              : 'border-slate-200 bg-slate-50/50'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconAccent(group.accent, enabled)}`}
                            >
                              <Icon className="h-4 w-4" />
                            </span>
                            <div>
                              <div className="text-xs font-bold text-slate-900">
                                {isVI ? item.titleVi : item.titleEn}
                              </div>
                              <p className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
                                {isVI ? item.descVi : item.descEn}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                              enabled
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {enabled ? (isVI ? 'Cho phép' : 'On') : isVI ? 'Tắt' : 'Off'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Owner Master-Detail Manager */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (4 spans): Member List & Default New-Member Policy */}
          <div className="lg:col-span-4 space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="border-b border-slate-100 p-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {isVI ? 'Danh sách thành viên' : 'Household Members'}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {isVI
                      ? `${regularList.length} thành viên · ${ownerList.length} chủ nhà`
                      : `${regularList.length} members · ${ownerList.length} owner`}
                  </p>
                </div>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <UserRound className="h-4 w-4" />
                </span>
              </div>

              {memberPerms.length > 4 && (
                <div className="p-3 border-b border-slate-100 bg-slate-50/50">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={isVI ? 'Tìm tên hoặc email…' : 'Search name or email…'}
                      className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {loading ? (
                <div className="p-4">
                  <PermissionsSkeleton
                    rows={3}
                    ariaLabel={isVI ? 'Đang tải danh sách thành viên…' : 'Loading member list…'}
                  />
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[430px] overflow-y-auto">
                  {filteredRegularList.length === 0 ? (
                    <div className="p-5 text-center text-xs text-slate-500">
                      {regularList.length === 0
                        ? isVI
                          ? 'Chưa có thành viên nào ngoài Chủ nhà.'
                          : 'No regular members yet.'
                        : isVI
                          ? 'Không tìm thấy thành viên phù hợp.'
                          : 'No matching members.'}
                    </div>
                  ) : (
                    filteredRegularList.map((member) => {
                      const active = selectedMemberId === member.houseMemberId;
                      const currentFlags =
                        drafts[member.houseMemberId] ?? toUpdatePayload(member);
                      const enabledTotal = countEnabled(currentFlags);
                      const dirty = isMemberDraftDirty(member, drafts[member.houseMemberId]);
                      return (
                        <button
                          key={member.houseMemberId}
                          type="button"
                          onClick={() => setSelectedMemberId(member.houseMemberId)}
                          className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition cursor-pointer ${
                            active
                              ? 'bg-blue-50/80 border-l-4 border-l-blue-600'
                              : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                                active
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {initialLetters(member.displayName)}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  {member.displayName}
                                </span>
                                {dirty && (
                                  <span
                                    title={isVI ? 'Chưa lưu thay đổi' : 'Unsaved changes'}
                                    className="h-2 w-2 rounded-full bg-blue-600 shrink-0"
                                  />
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {member.email ||
                                  (isVI ? 'Chưa có tài khoản' : 'No account linked')}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                enabledTotal > 0
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {enabledTotal}/7 {isVI ? 'quyền' : 'perms'}
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium">
                              {member.customized
                                ? isVI
                                  ? 'Tùy chỉnh'
                                  : 'Custom'
                                : isVI
                                  ? 'Mặc định'
                                  : 'Default'}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}

                  {filteredOwnerList.length > 0 && (
                    <div className="bg-amber-50/30">
                      <div className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-700/80 border-b border-amber-100/70">
                        {isVI ? 'Chủ nhà' : 'Owner'}
                      </div>
                      {filteredOwnerList.map((ownerItem) => {
                        const active = selectedMemberId === ownerItem.houseMemberId;
                        return (
                          <button
                            key={ownerItem.houseMemberId}
                            type="button"
                            onClick={() => setSelectedMemberId(ownerItem.houseMemberId)}
                            className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition cursor-pointer ${
                              active
                                ? 'bg-amber-50 border-l-4 border-l-amber-500'
                                : 'hover:bg-amber-50/60 border-l-4 border-l-transparent'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 text-xs font-bold">
                                {initialLetters(ownerItem.displayName)}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 truncate">
                                  {ownerItem.displayName}
                                </div>
                                {ownerItem.email && (
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {ownerItem.email}
                                  </div>
                                )}
                              </div>
                            </div>
                            <span className="rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800 shrink-0">
                              {isVI ? 'Toàn quyền' : 'Full Access'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Compact Secondary Card: New-Member Defaults */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <button
                type="button"
                onClick={() => setShowDefaultsCard((prev) => !prev)}
                className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <SlidersHorizontal className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      {isVI ? 'Quyền mặc định cho thành viên mới' : 'Default Privileges for New Members'}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {isVI
                        ? 'Áp dụng khi thành viên mới tham gia và chưa thiết lập riêng'
                        : 'Applied automatically to new members before custom edits'}
                    </div>
                  </div>
                </div>
                {showDefaultsCard ? (
                  <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                )}
              </button>

              {showDefaultsCard && defaultPolicy && (
                <form onSubmit={handleSaveDefaults} className="border-t border-slate-100 p-4 space-y-3 bg-slate-50/40">
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {isVI
                      ? 'Áp dụng tự động cho thành viên mới tham gia khi chưa thiết lập riêng. Các quyền điều khiển robot luôn tắt mặc định.'
                      : 'Applied automatically to newly joined members without per-member overrides. Control permissions always start disabled.'}
                  </p>
                  {(
                    [
                      ['memberLiveViewEnabled', isVI ? 'Xem Camera trực tiếp' : 'Live Camera View'],
                      ['memberHistoryEnabled', isVI ? 'Cảnh báo & Nhật ký' : 'Alerts & History'],
                      ['memberMediaEnabled', isVI ? 'Thư viện Ảnh & Video' : 'Media Gallery'],
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field} className="flex items-center justify-between gap-3 rounded-xl bg-white border border-slate-200/80 px-3 py-2.5">
                      <span className="text-xs font-semibold text-slate-800">{label}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setDefaultPolicy((prev) =>
                            prev ? { ...prev, [field]: !prev[field] } : prev
                          );
                          setSuccessMsg(null);
                        }}
                        role="switch"
                        aria-checked={defaultPolicy[field]}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                          defaultPolicy[field] ? 'bg-blue-600' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition ${
                            defaultPolicy[field] ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  ))}
                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={savingDefaults || !isDefaultsDirty}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
                    >
                      {savingDefaults ? (
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      <span>{isVI ? 'Lưu mặc định' : 'Save Defaults'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Right Column (8 spans): Selected Member Detail & 7 Functional Switches */}
          <div className="lg:col-span-8">
            {loading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <PermissionsSkeleton
                  rows={5}
                  ariaLabel={isVI ? 'Đang tải chi tiết phân quyền…' : 'Loading permission details…'}
                />
              </div>
            ) : !selectedOriginal ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
                <Shield className="h-9 w-9 text-slate-300 mx-auto" />
                <h3 className="text-sm font-bold text-slate-800">
                  {isVI ? 'Chưa có thành viên để phân quyền' : 'No Members to Configure'}
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  {isVI
                    ? 'Hãy mời người thân ở tab “Thành viên & Khuôn mặt”. Sau khi tham gia, bạn có thể tùy chỉnh từng quyền chi tiết tại đây.'
                    : 'Invite family members in the Members & Faces tab to customize their individual functional permissions here.'}
                </p>
              </div>
            ) : selectedOriginal.role === 'OWNER' ? (
              <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/70 to-orange-50/40 p-6 shadow-xs space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 text-sm font-bold">
                      {initialLetters(selectedOriginal.displayName)}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-amber-950">
                          {selectedOriginal.displayName}
                        </h3>
                        <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-900 uppercase">
                          {isVI ? 'Chủ nhà' : 'Owner'}
                        </span>
                      </div>
                      {selectedOriginal.email && (
                        <p className="text-xs text-amber-900/75 mt-0.5">{selectedOriginal.email}</p>
                      )}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-amber-950/85 leading-relaxed">
                  {isVI
                    ? 'Chủ nhà luôn có toàn quyền đối với tất cả 7 nhóm chức năng (giám sát, điều khiển robot, ra lệnh, quản lý quy trình/lịch trình) cũng như quản trị thành viên, bản đồ và cài đặt ngôi nhà.'
                    : 'The Home Owner always retains unrestricted access to all 7 functional capabilities as well as member, map, and home administration.'}
                </p>
              </div>
            ) : (
              selectedDraft && (
                <form
                  onSubmit={handleSaveMember}
                  className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden"
                >
                  {/* Member Summary Header & Presets */}
                  <div className="border-b border-slate-100 p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white text-sm font-bold shadow-xs">
                          {initialLetters(selectedOriginal.displayName)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-slate-900 truncate">
                              {selectedOriginal.displayName}
                            </h3>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                countEnabled(selectedDraft) > 0
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {countEnabled(selectedDraft)} / 7{' '}
                              {isVI ? 'chức năng đang bật' : 'enabled'}
                            </span>
                            {selectedDirty && (
                              <span className="rounded-full bg-blue-100 text-blue-800 px-2.5 py-0.5 text-[10px] font-bold">
                                {isVI ? 'Có thay đổi chưa lưu' : 'Unsaved'}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {selectedOriginal.hasAccount
                              ? selectedOriginal.email ||
                                (isVI ? 'Thành viên đã có tài khoản' : 'Account linked')
                              : isVI
                                ? 'Hồ sơ chưa liên kết tài khoản đăng nhập — quyền sẽ áp dụng ngay khi người này chấp nhận lời mời.'
                                : 'Profile not linked to a login account yet — permissions take effect once invited & accepted.'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Quick Presets */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold text-slate-500 mr-1">
                        {isVI ? 'Áp dụng nhanh:' : 'Quick presets:'}
                      </span>
                      <button
                        type="button"
                        onClick={() => applyPreset('monitor')}
                        className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 transition cursor-pointer"
                      >
                        {isVI ? 'Chỉ giám sát' : 'Monitor only'}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('monitor_control')}
                        className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100 transition cursor-pointer"
                      >
                        {isVI ? 'Giám sát & Điều khiển' : 'Monitor & Control'}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('all_on')}
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                      >
                        {isVI ? 'Bật tất cả' : 'Enable all'}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('all_off')}
                        className="rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 transition cursor-pointer"
                      >
                        {isVI ? 'Tắt tất cả' : 'Disable all'}
                      </button>
                    </div>
                  </div>

                  {/* 3 Functional Groups */}
                  <div className="divide-y divide-slate-100">
                    {PERMISSION_GROUPS.map((group) => (
                      <div key={group.id} className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${accentBadge(group.accent)}`}
                            >
                              {isVI ? group.titleVi : group.titleEn}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {isVI ? group.subtitleVi : group.subtitleEn}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          {group.items.map((item) => {
                            const Icon = item.icon;
                            const enabled = selectedDraft[item.key];
                            return (
                              <div
                                key={item.key}
                                className="rounded-xl border border-slate-200/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 transition"
                              >
                                <div className="flex items-start gap-3 min-w-0">
                                  <span
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconAccent(group.accent, enabled)}`}
                                  >
                                    <Icon className="h-4.5 w-4.5" />
                                  </span>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-bold text-slate-900">
                                        {isVI ? item.titleVi : item.titleEn}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                          enabled
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-slate-100 text-slate-600'
                                        }`}
                                      >
                                        {enabled
                                          ? isVI
                                            ? 'Cho phép'
                                            : 'Enabled'
                                          : isVI
                                            ? 'Tắt'
                                            : 'Disabled'}
                                      </span>
                                    </div>
                                    <p className="mt-1 text-[11px] text-slate-500 leading-normal">
                                      {isVI ? item.descVi : item.descEn}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center self-end sm:self-center shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleMemberPermission(item.key)}
                                    role="switch"
                                    aria-checked={enabled}
                                    aria-label={isVI ? item.titleVi : item.titleEn}
                                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                      enabled ? 'bg-blue-600' : 'bg-slate-300'
                                    }`}
                                  >
                                    <span
                                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                                        enabled ? 'translate-x-5' : 'translate-x-0'
                                      }`}
                                    />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Footer Action Bar */}
                  <div className="bg-slate-50/80 border-t border-slate-100 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Info className="h-4 w-4 text-blue-500 shrink-0" />
                      <span>
                        {isVI
                          ? `Thay đổi sẽ áp dụng ngay cho ${selectedOriginal.displayName} trên Web và Mobile.`
                          : `Changes take effect immediately for ${selectedOriginal.displayName} across Web and Mobile.`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <button
                        type="button"
                        disabled={savingMember || !selectedDirty}
                        onClick={handleResetMemberDraft}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
                      >
                        {isVI ? 'Khôi phục' : 'Reset'}
                      </button>
                      <button
                        type="submit"
                        disabled={savingMember || !selectedDirty}
                        className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 text-xs font-bold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 transition cursor-pointer disabled:opacity-50"
                      >
                        {savingMember ? (
                          <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        <span>{isVI ? 'Lưu phân quyền' : 'Save Permissions'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};
