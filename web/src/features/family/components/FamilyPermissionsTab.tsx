import React, { useEffect, useState } from 'react';
import {
  ShieldCheck, Shield, UserRound, Video, History, Image as ImageIcon,
  Check, AlertCircle, RefreshCw, LoaderCircle, Lock, Info, CheckCircle2,
} from 'lucide-react';
import { HouseAccessPolicy, MemberView, houseApi } from '../../../services';
import {
  getCachedHouseAccessPolicy,
  setCachedHouseAccessPolicy,
} from '../../../services/houseDataCaches';
import { Language } from '../../../types';
import { PermissionsSkeleton } from '../../../components/ui/SkeletonShimmer';

interface FamilyPermissionsTabProps {
  houseId: number;
  isOwner: boolean;
  members: MemberView[];
  lang: Language;
}

export const FamilyPermissionsTab: React.FC<FamilyPermissionsTabProps> = ({
  houseId,
  isOwner,
  members,
  lang,
}) => {
  const isVI = lang === 'vi';

  const cached = houseId ? getCachedHouseAccessPolicy(houseId) : undefined;
  const [policy, setPolicy] = useState<HouseAccessPolicy | null>(() => cached?.policy ?? null);
  const [initialPolicy, setInitialPolicy] = useState<HouseAccessPolicy | null>(() => cached?.policy ?? null);
  const [loading, setLoading] = useState(() => !cached);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Load House Access Policy from BE
  const fetchPolicy = async (silent = false) => {
    if (!silent && !getCachedHouseAccessPolicy(houseId)) {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await houseApi.getAccessPolicy(houseId);
      setPolicy(data);
      setInitialPolicy(data);
      setCachedHouseAccessPolicy(houseId, { policy: data, cachedAt: Date.now() });
    } catch (err: any) {
      setError(err?.message || (isVI ? 'Không thể tải chính sách phân quyền.' : 'Failed to load access policy.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!houseId) return;
    const entry = getCachedHouseAccessPolicy(houseId);
    if (entry) {
      setPolicy(entry.policy);
      setInitialPolicy(entry.policy);
      setLoading(false);
      if (Date.now() - entry.cachedAt >= 30_000) {
        void fetchPolicy(true);
      }
      return;
    }
    void fetchPolicy(false);
  }, [houseId]);

  // Handle Toggle
  const handleToggle = (key: keyof Omit<HouseAccessPolicy, 'revision'>) => {
    if (!isOwner || !policy) return;
    setPolicy((prev) => prev ? { ...prev, [key]: !prev[key] } : null);
    setSuccessMsg(null);
  };

  // Check if form is dirty
  const isDirty = Boolean(
    policy && initialPolicy && (
      policy.memberLiveViewEnabled !== initialPolicy.memberLiveViewEnabled ||
      policy.memberHistoryEnabled !== initialPolicy.memberHistoryEnabled ||
      policy.memberMediaEnabled !== initialPolicy.memberMediaEnabled
    )
  );

  // Save changes
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !policy) return;

    setSaving(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const updated = await houseApi.updateAccessPolicy(houseId, policy);
      setPolicy(updated);
      setInitialPolicy(updated);
      setCachedHouseAccessPolicy(houseId, { policy: updated, cachedAt: Date.now() });
      setSuccessMsg(isVI ? 'Đã lưu cấu hình phân quyền thành công!' : 'Access policy updated successfully!');
    } catch (err: any) {
      setError(err?.message || (isVI ? 'Lưu chính sách thất bại.' : 'Failed to update access policy.'));
      // Nếu có conflict revision thì nạp lại
      void fetchPolicy(false);
    } finally {
      setSaving(false);
    }
  };

  const ownerMembers = members.filter((m) => m.role === 'OWNER');
  const regularMembers = members.filter((m) => m.role !== 'OWNER');

  return (
    <div className="space-y-6">
      {/* 1. Header Banner & Intro */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-md shadow-indigo-500/20">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {isVI ? 'Chính Sách Phân Quyền & Vai Trò' : 'Access Policy & Member Roles'}
              </h2>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed max-w-2xl">
                {isVI
                  ? 'Quản lý phạm vi truy cập các tính năng quan trọng (Camera trực tiếp, Nhật ký cảnh báo và Kho ảnh/video) của các thành viên trong ngôi nhà.'
                  : 'Manage member access privileges for sensitive capabilities such as live camera feeds, audit logs, and media captures.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void fetchPolicy(false)}
            disabled={loading}
            className="inline-flex items-center gap-2 self-start sm:self-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isVI ? 'Tải lại' : 'Refresh'}</span>
          </button>
        </div>

        {/* Thông báo trạng thái */}
        {error && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
            <button type="button" onClick={() => setError(null)} className="font-semibold text-rose-800 hover:underline">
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* 2. Cột Trái (2 spans): Bảng điều khiển chính sách MEMBER */}
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-100 p-5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {isVI ? 'Quyền Hạn Chung Cho Thành Viên' : 'General Privileges for Members'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isVI ? 'Áp dụng tức thời cho mọi thành viên trong ngôi nhà.' : 'Applied immediately to all household accounts with MEMBER role.'}
                </p>
              </div>
              {!isVI && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-700">
                  {`Revision: v${policy?.revision ?? 0}`}
                </span>
              )}
            </div>

            {loading ? (
              <PermissionsSkeleton rows={3} ariaLabel={isVI ? 'Đang tải phân quyền…' : 'Loading permissions…'} />
            ) : !policy ? (
              <div className="p-8 text-center text-sm text-slate-500">
                {isVI ? 'Chưa có thông tin chính sách phân quyền.' : 'No access policy available.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {/* Quyền 1: Xem Trực Tiếp Camera */}
                <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${policy.memberLiveViewEnabled ? 'bg-sky-50 text-sky-600' : 'bg-slate-100 text-slate-400'}`}>
                      <Video className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {isVI ? 'Xem Trực Tiếp Camera Robot' : 'Live Camera View'}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${policy.memberLiveViewEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                          {policy.memberLiveViewEnabled ? (isVI ? 'Cho phép' : 'Enabled') : (isVI ? 'Tắt' : 'Disabled')}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 leading-normal">
                        {isVI
                          ? 'Cho phép thành viên xem hình ảnh trực tiếp từ camera của robot và theo dõi vị trí robot trên bản đồ.'
                          : 'Allows members to stream live MJPEG feeds from the robot camera and monitor real-time map positions.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center self-end sm:self-center shrink-0">
                    <button
                      type="button"
                      disabled={!isOwner}
                      onClick={() => handleToggle('memberLiveViewEnabled')}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${
                        policy.memberLiveViewEnabled ? 'bg-blue-600' : 'bg-slate-300'
                      }`}
                      role="switch"
                      aria-checked={policy.memberLiveViewEnabled}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          policy.memberLiveViewEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Quyền 2: Xem & Tải Thư Viện Media */}
                <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${policy.memberMediaEnabled ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
                      <ImageIcon className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {isVI ? 'Xem & Tải Thư Viện Ảnh / Video' : 'Media Captures & Downloads'}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${policy.memberMediaEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                          {policy.memberMediaEnabled ? (isVI ? 'Cho phép' : 'Enabled') : (isVI ? 'Tắt' : 'Disabled')}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 leading-normal">
                        {isVI
                          ? 'Cho phép thành viên truy cập thư viện bằng chứng, xem ảnh chụp tuần tra và video clip 10 giây được lưu trữ an toàn.'
                          : 'Allows members to access the capture gallery, view patrol snapshot photos, and stream 10s video clips.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center self-end sm:self-center shrink-0">
                    <button
                      type="button"
                      disabled={!isOwner}
                      onClick={() => handleToggle('memberMediaEnabled')}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${
                        policy.memberMediaEnabled ? 'bg-blue-600' : 'bg-slate-300'
                      }`}
                      role="switch"
                      aria-checked={policy.memberMediaEnabled}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          policy.memberMediaEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Quyền 3: Xem Lịch Sử & Sự Kiện An Ninh */}
                <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${policy.memberHistoryEnabled ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-400'}`}>
                      <History className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {isVI ? 'Xem Lịch Sử Tuần Tra & Cảnh Báo' : 'Mission History & Incident Alerts'}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${policy.memberHistoryEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                          {policy.memberHistoryEnabled ? (isVI ? 'Cho phép' : 'Enabled') : (isVI ? 'Tắt' : 'Disabled')}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 leading-normal">
                        {isVI
                          ? 'Cho phép thành viên xem nhật ký kết quả tuần tra, danh sách sự kiện cảm biến gas/khói và thông tin các vụ việc an ninh.'
                          : 'Allows members to inspect past patrol mission results, environment telemetry logs, and critical incident alerts.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center self-end sm:self-center shrink-0">
                    <button
                      type="button"
                      disabled={!isOwner}
                      onClick={() => handleToggle('memberHistoryEnabled')}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${
                        policy.memberHistoryEnabled ? 'bg-blue-600' : 'bg-slate-300'
                      }`}
                      role="switch"
                      aria-checked={policy.memberHistoryEnabled}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          policy.memberHistoryEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Chân form: Nút lưu */}
            <div className="bg-slate-50/80 border-t border-slate-100 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Info className="h-4 w-4 text-blue-500 shrink-0" />
                <span>
                  {isOwner
                    ? (isVI ? 'Thay đổi sẽ được áp dụng cho toàn bộ thiết bị của các thành viên.' : 'Changes apply immediately across all member devices.')
                    : (isVI ? 'Chỉ Chủ nhà mới có quyền chỉnh sửa các mục này.' : 'Only the house OWNER can modify these permissions.')}
                </span>
              </div>

              {isOwner && (
                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <button
                    type="button"
                    disabled={saving || !isDirty}
                    onClick={() => setPolicy(initialPolicy)}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
                  >
                    {isVI ? 'Khôi phục' : 'Reset'}
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !isDirty}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 text-xs font-bold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 transition cursor-pointer disabled:opacity-50"
                  >
                    {saving ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                    <span>{isVI ? 'Lưu chính sách' : 'Save Policy'}</span>
                  </button>
                </div>
              )}
            </div>
          </form>
        </div>

        {/* 3. Cột Phải (1 span): Ma trận vai trò & Danh sách quyền hạn */}
        <div className="space-y-6">
          {/* Card: Ma trận quyền hạn OWNER vs MEMBER */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <Shield className="h-4 w-4" />
              </span>
              <h3 className="text-sm font-bold text-slate-900">
                {isVI ? 'Phân Cấp Vai Trò' : 'Role Hierarchy'}
              </h3>
            </div>

            {/* Role 1: OWNER */}
            <div className="rounded-xl border border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-orange-50/40 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                  {isVI ? 'Chủ nhà' : 'CHỦ NHÀ (OWNER)'}
                </span>
                <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                  {ownerMembers.length} {isVI ? 'người' : 'user'}
                </span>
              </div>
              <ul className="text-[11px] text-amber-900/90 space-y-1 list-disc pl-4">
                <li>{isVI ? 'Toàn quyền cấu hình và điều khiển Robot' : 'Full robot command & teleoperation authority'}</li>
                <li>{isVI ? 'Kích hoạt bản đồ, tạo khu vực và điểm đến' : 'Map activation, Endpoints & Zones creation'}</li>
                <li>{isVI ? 'Mời, đổi tên và gỡ thành viên khỏi nhà' : 'Invite, rename and remove household members'}</li>
                <li>{isVI ? 'Toàn quyền cấu hình chính sách truy cập' : 'Full authority to configure access policy'}</li>
              </ul>
            </div>

            {/* Role 2: MEMBER */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <UserRound className="h-3.5 w-3.5 text-slate-600" />
                  {isVI ? 'Thành viên' : 'THÀNH VIÊN (MEMBER)'}
                </span>
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-extrabold text-slate-700">
                  {regularMembers.length} {isVI ? 'người' : 'users'}
                </span>
              </div>
              <ul className="text-[11px] text-slate-600 space-y-1 list-disc pl-4">
                <li>{isVI ? 'Xem camera (nếu chủ nhà cấp quyền)' : 'View camera (if granted by owner)'}</li>
                <li>{isVI ? 'Xem ảnh và video (nếu chủ nhà cấp quyền)' : 'View media (if granted by owner)'}</li>
                <li>{isVI ? 'Xem lịch sử (nếu chủ nhà cấp quyền)' : 'View history (if granted by owner)'}</li>
                <li>{isVI ? 'Không thể đổi cấu hình hay xóa bản đồ' : 'Cannot alter configuration or delete maps'}</li>
              </ul>
            </div>
          </div>

          {/* Card: Danh sách thành viên và vai trò */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isVI ? 'Thành Viên Trong Ngôi Nhà' : 'Household Members'} ({members.length})
            </h3>
            <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto pr-0.5">
              {members.map((member) => (
                <div key={member.houseMemberId} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${member.role === 'OWNER' ? 'bg-amber-500' : 'bg-slate-400'}`} />
                    <span className="font-semibold text-slate-800 truncate" title={member.displayName}>
                      {member.displayName}
                    </span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                    member.role === 'OWNER'
                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}>
                    {member.role === 'OWNER' ? (isVI ? 'Chủ nhà' : 'Owner') : (isVI ? 'Thành viên' : 'Member')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
