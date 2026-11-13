import React, { useState, useEffect, useCallback } from 'react';
import { 
  Home, 
  Users, 
  ShieldCheck, 
  MapPin, 
  AlignLeft, 
  Save, 
  Plus, 
  Mail, 
  MailX,
  Trash2, 
  Edit2, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Bell, 
  Flame, 
  Eye, 
  ShieldAlert, 
  LogOut,
  ChevronDown,
  RefreshCw,
  UserMinus,
  AlertTriangle,
  X,
  Bot,
  Cpu,
  Battery,
  Activity,
  Sliders,
  Thermometer,
  Wind,
  Droplets,
  Gauge
} from 'lucide-react';
import { useAppTranslation } from '../../../i18n';
import { formatDateTime, formatDateOnly } from '../../../utils/dateTime';
import { 
  HouseDetail, 
  MemberView, 
  HouseInvitationView, 
  AwayModeView, 
  UpdateAwayModeRequest,
  SensorThresholdView,
  SensorMetric,
  SensorThresholdWrite,
  houseApi,
  robotApi,
  RobotView,
  RobotStatusResponse
} from '../../../services';

interface OwnerHouseManagementProps {
  houses: HouseDetail[];
  selectedHouse: HouseDetail | null;
  onSelectHouse: (house: HouseDetail) => void;
  onHouseUpdated: (updatedHouse: HouseDetail) => void;
  onHouseLeft?: () => void;
  onOpenCreateHouse: () => void;
}

export const OwnerHouseManagement: React.FC<OwnerHouseManagementProps> = (props) => {
  const { isVI } = useAppTranslation();
  if (!props.selectedHouse) {
    return (
      <div className="p-8 text-center bg-white rounded-3xl border border-slate-200">
        <Home className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <h3 className="text-base font-bold text-slate-800">{isVI ? 'Chưa có ngôi nhà nào được chọn' : 'No home selected'}</h3>
        <p className="text-xs text-slate-500 mt-1 mb-4">{isVI ? 'Hãy tạo ngôi nhà đầu tiên hoặc kiểm tra lời mời để bắt đầu.' : 'Create your first home or review pending invitations to get started.'}</p>
        <button onClick={props.onOpenCreateHouse} className="px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 transition">{isVI ? '+ Tạo ngôi nhà mới' : '+ Create new home'}</button>
      </div>
    );
  }
  return <OwnerHouseManagementContent {...props} selectedHouse={props.selectedHouse} />;
};

type OwnerHouseManagementContentProps = Omit<OwnerHouseManagementProps, 'selectedHouse'> & { selectedHouse: HouseDetail };

const OwnerHouseManagementContent: React.FC<OwnerHouseManagementContentProps> = ({
  houses,
  selectedHouse,
  onSelectHouse,
  onHouseUpdated,
  onHouseLeft,
  onOpenCreateHouse,
}) => {
  const { isVI } = useAppTranslation();
  const isOwner = selectedHouse.membership.role === 'OWNER';

  // 1. House Profile Form State
  const [houseName, setHouseName] = useState(selectedHouse.house.houseName);
  const [address, setAddress] = useState(selectedHouse.house.address || '');
  const [description, setDescription] = useState(selectedHouse.house.description || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // 2. Members & Invitations State
  const [members, setMembers] = useState<MemberView[]>([]);
  const [invitations, setInvitations] = useState<HouseInvitationView[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [inviteMsg, setInviteMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Invitation Actions State (Resend & Revoke)
  const [resendingId, setResendingId] = useState<number | null>(null);

  // Member Rename State
  const [renamingMemberId, setRenamingMemberId] = useState<number | null>(null);
  const [newMemberName, setNewMemberName] = useState('');

  // Delete Member Confirmation Modal State
  const [memberToDelete, setMemberToDelete] = useState<MemberView | null>(null);
  const [isDeletingMember, setIsDeletingMember] = useState(false);

  // Revoke Invitation Modal State
  const [inviteToRevoke, setInviteToRevoke] = useState<HouseInvitationView | null>(null);
  const [isRevokingInvite, setIsRevokingInvite] = useState(false);

  // Leave House Confirmation Modal State
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [isLeavingHouse, setIsLeavingHouse] = useState(false);

  // 3. Away Mode State
  const [awayMode, setAwayMode] = useState<AwayModeView | null>(null);
  const [isLoadingAway, setIsLoadingAway] = useState(false);
  const [isSavingAway, setIsSavingAway] = useState(false);
  const [awayMsg, setAwayMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // 3b. Sensor Thresholds State
  const [sensorThresholds, setSensorThresholds] = useState<SensorThresholdView[]>([]);
  const [sensorMetrics, setSensorMetrics] = useState<Record<string, SensorMetric>>({});
  const [isLoadingThresholds, setIsLoadingThresholds] = useState(false);
  const [savingMetricType, setSavingMetricType] = useState<string | null>(null);
  const [thresholdMsg, setThresholdMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [thresholdEdits, setThresholdEdits] = useState<Record<string, { enabled: boolean; warningThreshold: number; criticalThreshold: number; unit: string }>>({});

  const loadSensorData = useCallback(async () => {
    setIsLoadingThresholds(true);
    try {
      const [mRes, tRes] = await Promise.allSettled([
        houseApi.getSensorMetrics(selectedHouse.house.houseId),
        houseApi.getSensorThresholds(selectedHouse.house.houseId),
      ]);
      const metricsMap = mRes.status === 'fulfilled' ? (mRes.value || {}) : {};
      const thresholdsList = tRes.status === 'fulfilled' ? (tRes.value || []) : [];
      setSensorMetrics(metricsMap);
      setSensorThresholds(thresholdsList);

      const edits: Record<string, { enabled: boolean; warningThreshold: number; criticalThreshold: number; unit: string }> = {};
      Object.keys(metricsMap).forEach(key => {
        const found = thresholdsList.find(t => t.metricType === key);
        const meta = metricsMap[key];
        edits[key] = {
          enabled: found?.configuration?.enabled ?? true,
          warningThreshold: found?.configuration?.warningThreshold ?? (meta?.minimum ?? 0),
          criticalThreshold: found?.configuration?.criticalThreshold ?? (meta?.maximum ?? 100),
          unit: found?.configuration?.unit || meta?.unit || 'COUNT',
        };
      });
      setThresholdEdits(edits);
    } catch {
      // ignore
    } finally {
      setIsLoadingThresholds(false);
    }
  }, [selectedHouse.house.houseId]);

  const handleSaveThreshold = async (metricType: string) => {
    const config = thresholdEdits[metricType];
    if (!config) return;
    setSavingMetricType(metricType);
    setThresholdMsg(null);
    try {
      const updated = await houseApi.updateSensorThreshold(selectedHouse.house.houseId, metricType, config);
      setSensorThresholds(prev => {
        const idx = prev.findIndex(t => t.metricType === metricType);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = updated;
          return next;
        }
        return [...prev, updated];
      });
      setThresholdMsg({ type: 'success', text: `Đã cập nhật ngưỡng cảnh báo cho cảm biến ${metricType} thành công!` });
      setTimeout(() => setThresholdMsg(null), 3500);
    } catch (err: any) {
      setThresholdMsg({ type: 'error', text: err?.message || `Lưu ngưỡng ${metricType} thất bại.` });
    } finally {
      setSavingMetricType(null);
    }
  };

  // 4. House Robots State
  const [robots, setRobots] = useState<RobotView[]>([]);
  const [robotStatuses, setRobotStatuses] = useState<RobotStatusResponse[]>([]);
  const [isLoadingRobots, setIsLoadingRobots] = useState(false);
  const [newRobotName, setNewRobotName] = useState('');
  const [newRobotSerial, setNewRobotSerial] = useState('');
  const [newRobotModel, setNewRobotModel] = useState('HSMIBot-ROS2');
  const [isCreatingRobot, setIsCreatingRobot] = useState(false);
  const [robotMsg, setRobotMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Load House Robots and Live Status
  const loadHouseRobots = useCallback(async (silent = false) => {
    if (!silent) setIsLoadingRobots(true);
    try {
      const [listRes, statusRes] = await Promise.allSettled([
        robotApi.listHouseRobots(selectedHouse.house.houseId),
        robotApi.listHouseRobotStatus(selectedHouse.house.houseId),
      ]);
      if (listRes.status === 'fulfilled') setRobots(listRes.value || []);
      if (statusRes.status === 'fulfilled') setRobotStatuses(statusRes.value || []);
    } catch {
      // ignore
    } finally {
      if (!silent) setIsLoadingRobots(false);
    }
  }, [selectedHouse.house.houseId]);

  // Load Members and Invitations (hỗ trợ silent update để không nháy giao diện khi poll)
  const loadMembersAndInvitations = useCallback(async (silent = false) => {
    if (!silent) setIsLoadingMembers(true);
    try {
      // Chỉ lấy các thành viên ACTIVE (đang hoạt động trong nhà, loại bỏ thành viên đã LEFT/REMOVED)
      const memberRes = await houseApi.listHouseMembers(selectedHouse.house.houseId, 'ACTIVE', 0, 50);
      setMembers((memberRes.items || []).filter(m => m.status === 'ACTIVE'));

      if (isOwner) {
        const invRes = await houseApi.listHouseInvitations(selectedHouse.house.houseId, 'PENDING', 0, 50);
        setInvitations(invRes.items || []);
      }
    } catch {
      // ignore
    } finally {
      if (!silent) setIsLoadingMembers(false);
    }
  }, [selectedHouse.house.houseId, isOwner]);

  // Sync selectedHouse data & Setup Real-time Polling & Focus Listener
  useEffect(() => {
    setHouseName(selectedHouse.house.houseName);
    setAddress(selectedHouse.house.address || '');
    setDescription(selectedHouse.house.description || '');
    setProfileMsg(null);
    loadMembersAndInvitations(false);
    loadAwayMode();
    loadHouseRobots(false);

    // 1. Tự động kiểm tra cập nhật real-time mỗi 3 giây
    const pollInterval = setInterval(() => {
      loadMembersAndInvitations(true);
      loadHouseRobots(true);
    }, 3000);

    // 2. Cập nhật ngay lập tức khi người dùng chuyển tab/cửa sổ quay lại
    const handleFocus = () => {
      loadMembersAndInvitations(true);
      loadHouseRobots(true);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadMembersAndInvitations(true);
        loadHouseRobots(true);
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(pollInterval);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [selectedHouse.house.houseId, loadMembersAndInvitations, loadHouseRobots]);

  // Register New Robot (OWNER only)
  const handleCreateRobot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRobotName.trim() || !newRobotSerial.trim()) {
      setRobotMsg({ type: 'error', text: 'Vui lòng nhập đầy đủ Tên Robot và Mã Serial.' });
      return;
    }
    setIsCreatingRobot(true);
    setRobotMsg(null);
    try {
      const created = await robotApi.createHouseRobot(selectedHouse.house.houseId, {
        robotName: newRobotName.trim(),
        serialNumber: newRobotSerial.trim(),
        model: newRobotModel.trim() || undefined,
      });
      setNewRobotName('');
      setNewRobotSerial('');
      setRobotMsg({ type: 'success', text: `Đã đăng ký robot "${created.robotName}" (ID #${created.robotId}) thành công!` });
      setTimeout(() => setRobotMsg(null), 4000);
      loadHouseRobots(true);
    } catch (err: any) {
      setRobotMsg({ type: 'error', text: err?.message || 'Không thể đăng ký robot mới.' });
    } finally {
      setIsCreatingRobot(false);
    }
  };

  // Load Away Mode
  const loadAwayMode = async () => {
    setIsLoadingAway(true);
    try {
      const awayData = await houseApi.getAwayMode(selectedHouse.house.houseId);
      setAwayMode(awayData);
    } catch {
      // ignore
    } finally {
      setIsLoadingAway(false);
    }
  };

  // 1. Submit House Profile Update
  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!houseName.trim()) {
      setProfileMsg({ type: 'error', text: 'Tên ngôi nhà không được để trống.' });
      return;
    }

    setIsSavingProfile(true);
    setProfileMsg(null);

    try {
      const updatedView = await houseApi.updateHouse(selectedHouse.house.houseId, {
        houseName: houseName.trim(),
        address: address.trim() || null,
        description: description.trim() || null,
      });

      const updatedDetail: HouseDetail = {
        ...selectedHouse,
        house: updatedView,
      };

      onHouseUpdated(updatedDetail);
      setProfileMsg({ type: 'success', text: 'Cập nhật thông tin ngôi nhà thành công!' });
      setTimeout(() => setProfileMsg(null), 3000);
    } catch (err: any) {
      setProfileMsg({ type: 'error', text: err?.message || 'Không thể lưu thông tin nhà.' });
    } finally {
      setIsSavingProfile(false);
    }
  };

  // 2. Submit Invite Member
  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;

    setIsInviting(true);
    setInviteMsg(null);

    try {
      await houseApi.inviteMember(selectedHouse.house.houseId, {
        email: inviteEmail.trim().toLowerCase(),
      });
      setInviteEmail('');
      setInviteMsg({ type: 'success', text: `Đã gửi lời mời tham gia tới ${inviteEmail}!` });
      setTimeout(() => setInviteMsg(null), 4000);
      loadMembersAndInvitations();
    } catch (err: any) {
      setInviteMsg({ type: 'error', text: err?.message || 'Không thể gửi lời mời.' });
    } finally {
      setIsInviting(false);
    }
  };

  // 3. Rename Member
  const handleRenameMember = async (memberId: number) => {
    if (!newMemberName.trim()) return;
    try {
      await houseApi.renameHouseMember(selectedHouse.house.houseId, memberId, newMemberName.trim());
      setRenamingMemberId(null);
      setNewMemberName('');
      setInviteMsg({ type: 'success', text: 'Đã đổi tên thành viên thành công.' });
      setTimeout(() => setInviteMsg(null), 4000);
      loadMembersAndInvitations(true);
    } catch (err: any) {
      setInviteMsg({ type: 'error', text: err?.message || 'Không thể đổi tên thành viên.' });
      setTimeout(() => setInviteMsg(null), 5000);
    }
  };

  // 4. Remove Member Confirmation
  const handleConfirmDeleteMember = async () => {
    if (!memberToDelete) return;
    setIsDeletingMember(true);
    try {
      await houseApi.removeHouseMember(selectedHouse.house.houseId, memberToDelete.houseMemberId);
      const deletedName = memberToDelete.displayName;
      setMemberToDelete(null);
      setInviteMsg({ type: 'success', text: `Đã xóa thành viên "${deletedName}" khỏi ngôi nhà.` });
      setTimeout(() => setInviteMsg(null), 4000);
      loadMembersAndInvitations(true);
    } catch (err: any) {
      setInviteMsg({ type: 'error', text: err?.message || 'Không thể xóa thành viên.' });
      setTimeout(() => setInviteMsg(null), 5000);
    } finally {
      setIsDeletingMember(false);
    }
  };

  // 5. Leave House (Member) Confirmation
  const handleConfirmLeaveHouse = async () => {
    setIsLeavingHouse(true);
    try {
      await houseApi.leaveHouse(selectedHouse.house.houseId);
      setIsLeaveModalOpen(false);
      if (onHouseLeft) {
        onHouseLeft();
      }
    } catch (err: any) {
      setIsLeaveModalOpen(false);
      setInviteMsg({ type: 'error', text: err?.message || 'Rời nhà không thành công.' });
      setTimeout(() => setInviteMsg(null), 5000);
    } finally {
      setIsLeavingHouse(false);
    }
  };

  // 6. Resend Invitation Email (Chỉ OWNER)
  const handleResendInvite = async (invitationId: number, email: string) => {
    setResendingId(invitationId);
    try {
      await houseApi.resendInvitationEmail(selectedHouse.house.houseId, invitationId);
      setInviteMsg({ type: 'success', text: `Đã gửi lại email lời mời tới ${email}!` });
      setTimeout(() => setInviteMsg(null), 4000);
      loadMembersAndInvitations(true);
    } catch (err: any) {
      setInviteMsg({ type: 'error', text: err?.message || 'Không thể gửi lại email lời mời.' });
      setTimeout(() => setInviteMsg(null), 5000);
    } finally {
      setResendingId(null);
    }
  };

  // 7. Revoke Invitation (Chỉ OWNER) Confirmation
  const handleConfirmRevokeInvite = async () => {
    if (!inviteToRevoke) return;
    const invId = inviteToRevoke.invitationId;
    const email = inviteToRevoke.invitedEmail;
    setIsRevokingInvite(true);
    try {
      await houseApi.revokeInvitation(selectedHouse.house.houseId, invId);
      // Cập nhật ngay lập tức trên UI (0ms) để không còn thấy lời mời
      setInvitations(prev => prev.filter(item => item.invitationId !== invId));
      setInviteToRevoke(null);
      setInviteMsg({ type: 'success', text: `Đã thu hồi lời mời tới ${email}.` });
      setTimeout(() => setInviteMsg(null), 4000);
      loadMembersAndInvitations(true);
    } catch (err: any) {
      setInviteToRevoke(null);
      setInviteMsg({ type: 'error', text: err?.message || 'Không thể thu hồi lời mời.' });
      setTimeout(() => setInviteMsg(null), 5000);
    } finally {
      setIsRevokingInvite(false);
    }
  };

  // 8. Update Away Mode
  const handleSaveAwayMode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!awayMode) return;

    setIsSavingAway(true);
    setAwayMsg(null);

    try {
      const updated = await houseApi.updateAwayMode(selectedHouse.house.houseId, awayMode.configuration);
      setAwayMode(updated);
      setAwayMsg({ type: 'success', text: 'Đã lưu cấu hình Chế độ Vắng nhà thành công!' });
      setTimeout(() => setAwayMsg(null), 3000);
    } catch (err: any) {
      setAwayMsg({ type: 'error', text: err?.message || 'Không thể lưu cấu hình Away Mode.' });
    } finally {
      setIsSavingAway(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* 1. Header Card: Tổng quan ngôi nhà */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div className="flex items-center space-x-4">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shadow-inner">
              <Home className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center space-x-2.5">
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">{selectedHouse.house.houseName}</h2>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold tracking-wide ${
                  isOwner ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'
                }`}>
                  {isOwner ? (isVI ? 'CHỦ NHÀ (OWNER)' : 'OWNER') : (isVI ? 'THÀNH VIÊN (MEMBER)' : 'MEMBER')}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 flex items-center space-x-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                <span>{selectedHouse.house.address || 'Chưa thiết lập địa chỉ cụ thể'}</span>
              </p>
            </div>
          </div>

          {/* Quick House Selector if multi-house */}
          {houses.length > 1 && (
            <div className="flex items-center space-x-2">
              <span className="text-xs font-bold text-slate-400">{isVI ? 'Đổi nhà:' : 'Switch:'}</span>
              <select
                value={selectedHouse.house.houseId}
                onChange={(e) => {
                  const target = houses.find(h => h.house.houseId === Number(e.target.value));
                  if (target) onSelectHouse(target);
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 outline-none cursor-pointer"
              >
                {houses.map(h => (
                  <option key={h.house.houseId} value={h.house.houseId}>
                    {h.house.houseName} ({h.membership.role === 'OWNER' ? 'Chủ' : 'Thành viên'})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 2. Section: Thông tin chi tiết & Chỉnh sửa */}
        <div className="pt-6">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center space-x-2 mb-4">
            <AlignLeft className="w-4 h-4 text-blue-600" />
            <span>{isVI ? 'Thông tin hồ sơ ngôi nhà' : 'Home Profile Information'}</span>
          </h3>

          {profileMsg && (
            <div className={`p-3 rounded-2xl mb-4 text-xs font-bold flex items-center space-x-2 ${
              profileMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
            }`}>
              {profileMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-red-600" />}
              <span>{profileMsg.text}</span>
            </div>
          )}

          {isOwner ? (
            <form onSubmit={handleUpdateProfile} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Tên ngôi nhà <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={houseName}
                  onChange={(e) => setHouseName(e.target.value)}
                  placeholder="Nhập tên nhà..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-xs font-medium text-slate-900 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Địa chỉ
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Nhập địa chỉ nhà..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-xs font-medium text-slate-900 outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Mô tả không gian sinh hoạt
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Mô tả số phòng, diện tích hoặc khu vực cần robot bảo vệ..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-xs font-medium text-slate-900 outline-none resize-none"
                />
              </div>

              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSavingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{isVI ? 'Lưu thông tin nhà' : 'Save home profile'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 text-xs space-y-2">
              <p><strong className="text-slate-600">Tên nhà:</strong> {selectedHouse.house.houseName}</p>
              <p><strong className="text-slate-600">Địa chỉ:</strong> {selectedHouse.house.address || 'Chưa cập nhật'}</p>
              <p><strong className="text-slate-600">Mô tả:</strong> {selectedHouse.house.description || 'Không có mô tả'}</p>
              <div className="pt-3 border-t border-slate-200 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsLeaveModalOpen(true)}
                  className="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{isVI ? 'Rời khỏi ngôi nhà này' : 'Leave this home'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2. Section: Quản lý Thành viên trong gia đình & Lời mời */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-2xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 flex items-center space-x-2">
              <Users className="w-5 h-5 text-blue-600" />
              <span>{isVI ? 'Thành viên gia đình' : 'Family Members'} ({members.length})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Danh sách những người có quyền truy cập và giám sát robot trong ngôi nhà này.
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => loadMembersAndInvitations(false)}
              disabled={isLoadingMembers}
              title="Làm mới danh sách thành viên & lời mời"
              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-blue-600 text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMembers ? 'animate-spin text-blue-600' : ''}`} />
              <span>{isVI ? 'Làm mới' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Form Gửi Lời Mời Mới (Chỉ OWNER) */}
        {isOwner && (
          <form onSubmit={handleSendInvite} className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-3">
            <h4 className="text-xs font-extrabold text-blue-900 flex items-center space-x-1.5">
              <Mail className="w-4 h-4 text-blue-600" />
              <span>Mời thành viên mới tham gia ngôi nhà</span>
            </h4>
            <div className="flex items-center space-x-2">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Nhập địa chỉ email người thân..."
                className="flex-1 px-3.5 py-2 rounded-xl bg-white border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-xs font-medium text-slate-900 outline-none"
              />
              <button
                type="submit"
                disabled={isInviting}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-xs cursor-pointer shrink-0 disabled:opacity-50"
              >
                {isInviting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>Gửi lời mời</span>
              </button>
            </div>
            {inviteMsg && (
              <p className={`text-xs font-bold ${inviteMsg.type === 'success' ? 'text-emerald-700' : 'text-red-600'}`}>
                {inviteMsg.text}
              </p>
            )}
          </form>
        )}

        {/* Danh sách thành viên */}
        {isLoadingMembers ? (
          <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center space-x-2">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            <span>Đang tải danh sách thành viên...</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl overflow-hidden">
            {members.map((member) => {
              const memberIsOwner = member.role === 'OWNER';
              const isRenaming = renamingMemberId === member.houseMemberId;

              return (
                <div key={member.houseMemberId} className="p-4 flex items-center justify-between hover:bg-slate-50/60 transition">
                  <div className="flex items-center space-x-3">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs ${
                      memberIsOwner ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
                    }`}>
                      {member.displayName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      {isRenaming ? (
                        <div className="flex items-center space-x-2">
                          <input
                            type="text"
                            value={newMemberName}
                            onChange={(e) => setNewMemberName(e.target.value)}
                            placeholder="Tên mới..."
                            className="px-2 py-1 text-xs border border-blue-400 rounded-lg outline-none font-bold"
                          />
                          <button
                            onClick={() => handleRenameMember(member.houseMemberId)}
                            className="px-2 py-1 bg-blue-600 text-white rounded-lg text-[10px] font-bold"
                          >
                            Lưu
                          </button>
                          <button
                            onClick={() => setRenamingMemberId(null)}
                            className="px-2 py-1 bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center space-x-2">
                          <p className="text-xs font-bold text-slate-900">{member.displayName}</p>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            memberIsOwner ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-700'
                          }`}>
                            {memberIsOwner ? 'Chủ sở hữu' : 'Thành viên'}
                          </span>
                        </div>
                      )}
                      <p className="text-[11px] text-slate-400">
                        {member.accountId ? 'Đã liên kết tài khoản' : 'Hồ sơ trong nhà (Chưa có tài khoản)'}
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  {isOwner && !memberIsOwner && (
                    <div className="flex items-center space-x-1.5">
                      <button
                        onClick={() => {
                          setRenamingMemberId(member.houseMemberId);
                          setNewMemberName(member.displayName);
                        }}
                        title="Đổi tên hiển thị"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setMemberToDelete(member)}
                        title="Xóa khỏi nhà"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Lời mời đang chờ (Chỉ OWNER) */}
        {isOwner && invitations.length > 0 && (
          <div className="pt-2">
            <h4 className="text-xs font-extrabold text-slate-700 mb-2.5 flex items-center space-x-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              <span>Lời mời đang chờ chấp nhận ({invitations.length})</span>
            </h4>
            <div className="space-y-2">
              {invitations.map((inv) => (
                <div key={inv.invitationId} className="px-3.5 py-2.5 rounded-xl bg-amber-50/60 border border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-slate-900">{inv.invitedEmail}</span>
                    <span className="text-[10px] text-slate-400 ml-2">
                      (Hết hạn: {formatDateOnly(inv.expiresAt, true)})
                    </span>
                    {inv.emailDeliveryStatus && (
                      <span className={`ml-2 px-1.5 py-0.5 rounded text-[9px] font-bold ${
                        inv.emailDeliveryStatus === 'SENT' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'
                      }`}>
                        Mail: {inv.emailDeliveryStatus}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center space-x-2 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-amber-200/70 text-amber-900 font-extrabold text-[10px]">
                      ĐANG CHỜ
                    </span>
                    <button
                      onClick={() => handleResendInvite(inv.invitationId, inv.invitedEmail)}
                      disabled={resendingId === inv.invitationId || isRevokingInvite}
                      title="Gửi lại email lời mời"
                      className="px-2 py-1 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition text-[11px] font-bold flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                    >
                      {resendingId === inv.invitationId ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Mail className="w-3 h-3" />
                      )}
                      <span>Gửi lại</span>
                    </button>
                    <button
                      onClick={() => setInviteToRevoke(inv)}
                      disabled={resendingId === inv.invitationId || isRevokingInvite}
                      title="Thu hồi lời mời này"
                      className="px-2 py-1 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition text-[11px] font-bold flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                    >
                      <MailX className="w-3 h-3" />
                      <span>Thu hồi</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. Section: Cấu hình Chế độ Vắng nhà (Away Mode) */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-2xs">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 flex items-center space-x-2">
              <ShieldCheck className="w-5 h-5 text-indigo-600" />
              <span>{isVI ? 'Chế độ vắng nhà (Away Mode)' : 'Away Mode Configuration'}</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tự động kích hoạt tuần tra tăng cường và phát hiện bất thường khi các thành viên rời khỏi nhà.
            </p>
          </div>
        </div>

        {awayMsg && (
          <div className={`p-3 rounded-2xl my-4 text-xs font-bold flex items-center space-x-2 ${
            awayMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
          }`}>
            {awayMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-red-600" />}
            <span>{awayMsg.text}</span>
          </div>
        )}

        {isLoadingAway ? (
          <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center space-x-2">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
            <span>Đang tải cấu hình Away Mode...</span>
          </div>
        ) : awayMode ? (
          <form onSubmit={handleSaveAwayMode} className="pt-5 space-y-5">
            {/* Toggle Enable */}
            <div className="flex items-center justify-between p-4 rounded-2xl bg-indigo-50/50 border border-indigo-100">
              <div>
                <span className="text-xs font-extrabold text-indigo-950 block">Kích hoạt Chế độ Vắng nhà</span>
                <span className="text-[11px] text-indigo-700 font-medium">Bật hệ thống giám sát chủ động bảo vệ ngôi nhà</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  checked={awayMode.configuration.enabled}
                  onChange={(e) => setAwayMode({
                    ...awayMode,
                    configuration: { ...awayMode.configuration, enabled: e.target.checked }
                  })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            {/* Time Settings */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center space-x-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Giờ bắt đầu vắng nhà</span>
                </label>
                <input
                  type="time"
                  disabled={!isOwner}
                  value={awayMode.configuration.startTime || ''}
                  onChange={(e) => setAwayMode({
                    ...awayMode,
                    configuration: { ...awayMode.configuration, startTime: e.target.value || null }
                  })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 text-xs font-bold text-slate-900 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center space-x-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Giờ kết thúc vắng nhà</span>
                </label>
                <input
                  type="time"
                  disabled={!isOwner}
                  value={awayMode.configuration.endTime || ''}
                  onChange={(e) => setAwayMode({
                    ...awayMode,
                    configuration: { ...awayMode.configuration, endTime: e.target.value || null }
                  })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 text-xs font-bold text-slate-900 outline-none"
                />
              </div>
            </div>

            {/* Detection features checkboxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <label className="flex items-center space-x-2.5 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  checked={awayMode.configuration.movementDetectionEnabled}
                  onChange={(e) => setAwayMode({
                    ...awayMode,
                    configuration: { ...awayMode.configuration, movementDetectionEnabled: e.target.checked }
                  })}
                  className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                />
                <span className="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
                  <Eye className="w-3.5 h-3.5 text-blue-600" />
                  <span>Phát hiện chuyển động lạ</span>
                </span>
              </label>

              <label className="flex items-center space-x-2.5 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  checked={awayMode.configuration.intrusionDetectionEnabled}
                  onChange={(e) => setAwayMode({
                    ...awayMode,
                    configuration: { ...awayMode.configuration, intrusionDetectionEnabled: e.target.checked }
                  })}
                  className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                />
                <span className="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-purple-600" />
                  <span>Báo động xâm nhập trái phép</span>
                </span>
              </label>

              <label className="flex items-center space-x-2.5 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  checked={awayMode.configuration.fireDetectionEnabled}
                  onChange={(e) => setAwayMode({
                    ...awayMode,
                    configuration: { ...awayMode.configuration, fireDetectionEnabled: e.target.checked }
                  })}
                  className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                />
                <span className="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
                  <Flame className="w-3.5 h-3.5 text-amber-600" />
                  <span>Giám sát nhiệt độ & nguy cơ cháy</span>
                </span>
              </label>

              <label className="flex items-center space-x-2.5 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  checked={awayMode.configuration.notificationEnabled}
                  onChange={(e) => setAwayMode({
                    ...awayMode,
                    configuration: { ...awayMode.configuration, notificationEnabled: e.target.checked }
                  })}
                  className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                />
                <span className="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
                  <Bell className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Thông báo đẩy khẩn cấp</span>
                </span>
              </label>
            </div>

            {isOwner && (
              <div className="flex justify-end pt-3">
                <button
                  type="submit"
                  disabled={isSavingAway}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSavingAway ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Lưu cấu hình Vắng nhà</span>
                </button>
              </div>
            )}
          </form>
        ) : null}
      </div>

      {/* 3b. Section: Cấu hình Ngưỡng Cảm biến An toàn Nhà (Sensor Thresholds) */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-2xs">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 flex items-center space-x-2">
              <Sliders className="w-5 h-5 text-indigo-600" />
              <span>Ngưỡng Cảnh Báo Cảm Biến Môi Trường</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Thiết lập ngưỡng cảnh báo (Warning) và nguy cấp (Critical) cho từng loại cảm biến phần cứng của ngôi nhà.
            </p>
          </div>
          <button
            type="button"
            onClick={loadSensorData}
            disabled={isLoadingThresholds}
            className="p-2 hover:bg-slate-100 text-slate-500 rounded-xl transition cursor-pointer"
            title="Làm mới ngưỡng cảm biến"
          >
            <RefreshCw className={`w-4 h-4 ${isLoadingThresholds ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {thresholdMsg && (
          <div className={`mt-4 p-3.5 rounded-2xl flex items-center space-x-2 text-xs font-semibold ${
            thresholdMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
          }`}>
            {thresholdMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />}
            <span>{thresholdMsg.text}</span>
          </div>
        )}

        {isLoadingThresholds && Object.keys(sensorMetrics).length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center space-x-2">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
            <span>Đang tải thông số cảm biến nhà...</span>
          </div>
        ) : Object.keys(sensorMetrics).length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Chưa có danh mục cảm biến nào được cấu hình cho ngôi nhà.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-5">
            {(Object.entries(sensorMetrics) as [string, SensorMetric][]).map(([metricKey, metricMeta]) => {
              const edit = thresholdEdits[metricKey] || {
                enabled: true,
                warningThreshold: metricMeta.minimum,
                criticalThreshold: metricMeta.maximum,
                unit: metricMeta.unit,
              };
              const isSavingThis = savingMetricType === metricKey;

              const getMetricLabel = (key: string) => {
                switch (key) {
                  case 'TEMPERATURE': return { name: 'Nhiệt độ (Temperature)', icon: Thermometer, color: 'text-amber-500' };
                  case 'SMOKE': return { name: 'Khói & Cháy (Smoke)', icon: Flame, color: 'text-rose-500' };
                  case 'AIR_QUALITY': return { name: 'Chất lượng không khí (Air Quality)', icon: Wind, color: 'text-sky-500' };
                  case 'HUMIDITY': return { name: 'Độ ẩm không khí (Humidity)', icon: Droplets, color: 'text-cyan-500' };
                  default: return { name: key, icon: Gauge, color: 'text-indigo-500' };
                }
              };

              const info = getMetricLabel(metricKey);
              const IconComp = info.icon;

              return (
                <div key={metricKey} className={`p-4 rounded-2xl border transition-all ${
                  edit.enabled ? 'border-slate-200/90 bg-slate-50/50' : 'border-slate-200 bg-slate-100/60 opacity-70'
                }`}>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200/60">
                    <div className="flex items-center space-x-2.5">
                      <div className={`p-2 rounded-xl bg-white shadow-2xs ${info.color}`}>
                        <IconComp className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-800">{info.name}</h4>
                        <div className="flex items-center space-x-2 mt-0.5">
                          <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                            {metricMeta.sensorType}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Đo: [{metricMeta.minimum} - {metricMeta.maximum}] {metricMeta.unit}
                          </span>
                        </div>
                      </div>
                    </div>

                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!isOwner}
                        checked={edit.enabled}
                        onChange={(e) => setThresholdEdits({
                          ...thresholdEdits,
                          [metricKey]: { ...edit, enabled: e.target.checked }
                        })}
                        className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-700 mb-1">
                        Ngưỡng Cảnh Báo (Warning)
                      </label>
                      <input
                        type="number"
                        disabled={!isOwner || !edit.enabled}
                        value={edit.warningThreshold}
                        min={metricMeta.minimum}
                        max={metricMeta.maximum}
                        step="any"
                        onChange={(e) => setThresholdEdits({
                          ...thresholdEdits,
                          [metricKey]: { ...edit, warningThreshold: parseFloat(e.target.value) || 0 }
                        })}
                        className="w-full px-2.5 py-1.5 bg-white rounded-xl border border-amber-300 text-xs font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-amber-400/20"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-rose-700 mb-1">
                        Ngưỡng Nguy Cấp (Critical)
                      </label>
                      <input
                        type="number"
                        disabled={!isOwner || !edit.enabled}
                        value={edit.criticalThreshold}
                        min={metricMeta.minimum}
                        max={metricMeta.maximum}
                        step="any"
                        onChange={(e) => setThresholdEdits({
                          ...thresholdEdits,
                          [metricKey]: { ...edit, criticalThreshold: parseFloat(e.target.value) || 0 }
                        })}
                        className="w-full px-2.5 py-1.5 bg-white rounded-xl border border-rose-300 text-xs font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-rose-400/20"
                      />
                    </div>
                  </div>

                  {isOwner && (
                    <div className="flex justify-end mt-3 pt-2.5 border-t border-slate-200/50">
                      <button
                        type="button"
                        onClick={() => handleSaveThreshold(metricKey)}
                        disabled={isSavingThis}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
                      >
                        {isSavingThis ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                        <span>{isSavingThis ? 'Đang lưu...' : 'Lưu chỉ số'}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Section: Quản lý Thiết bị Robot trong Nhà (House Robots) */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-2xs">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 flex items-center space-x-2">
              <Bot className="w-5 h-5 text-sky-600" />
              <span>Thiết bị Robot trong Nhà ({robots.length})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Danh sách robot được đăng ký và trạng thái kết nối MQTT v2 trực tiếp từ phần cứng.
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadHouseRobots(false)}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition cursor-pointer"
            title="Làm mới trạng thái robot"
          >
            <RefreshCw className={`w-4 h-4 ${isLoadingRobots ? 'animate-spin text-sky-600' : ''}`} />
          </button>
        </div>

        {robotMsg && (
          <div className={`p-3 rounded-2xl my-4 text-xs font-bold flex items-center space-x-2 ${
            robotMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
          }`}>
            {robotMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-red-600" />}
            <span>{robotMsg.text}</span>
          </div>
        )}

        {/* Form Đăng ký Robot mới (Chỉ OWNER) */}
        {isOwner && (
          <form onSubmit={handleCreateRobot} className="mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="text-xs font-extrabold text-slate-800 flex items-center space-x-1.5">
              <Plus className="w-3.5 h-3.5 text-sky-600" />
              <span>Đăng ký Robot mới cho ngôi nhà</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Tên Robot *</label>
                <input
                  type="text"
                  value={newRobotName}
                  onChange={(e) => setNewRobotName(e.target.value)}
                  placeholder="VD: HSMIBot Phòng Khách"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Mã Serial (Serial Number) *</label>
                <input
                  type="text"
                  value={newRobotSerial}
                  onChange={(e) => setNewRobotSerial(e.target.value)}
                  placeholder="VD: HSMI-ROS2-001"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono font-semibold text-slate-900 outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Model</label>
                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    value={newRobotModel}
                    onChange={(e) => setNewRobotModel(e.target.value)}
                    placeholder="HSMIBot-ROS2"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 outline-none focus:border-sky-500"
                  />
                  <button
                    type="submit"
                    disabled={isCreatingRobot}
                    className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {isCreatingRobot ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>Thêm Robot</span>
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* Danh sách Robot */}
        <div className="mt-4 space-y-3">
          {isLoadingRobots && robots.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center space-x-2">
              <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
              <span>Đang tải danh sách robot...</span>
            </div>
          ) : robots.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              Chưa có thiết bị robot nào được đăng ký cho ngôi nhà này.
            </div>
          ) : (
            robots.map((robot) => {
              const live = robotStatuses.find((s) => s.robotId === robot.robotId);
              const isOnline = live?.online ?? (robot.status === 'ONLINE');
              const pose = live?.pose;
              return (
                <div
                  key={robot.robotId}
                  className="p-4 rounded-2xl border border-slate-200/90 bg-white hover:border-sky-200 transition flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="flex items-start space-x-3.5">
                    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                      isOnline ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}>
                      <Bot className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">{robot.robotName}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-100 text-slate-700">
                          #{robot.robotId} • {robot.serialNumber}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center space-x-1 ${
                          isOnline ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                          <span>{isOnline ? 'ONLINE' : (live?.status || robot.status || 'OFFLINE')}</span>
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 mt-1">
                        <span className="flex items-center space-x-1">
                          <Cpu className="w-3.5 h-3.5 text-slate-400" />
                          <span>Model: <strong className="text-slate-700">{robot.model || 'HSMIBot'}</strong></span>
                        </span>
                        {live?.batteryVoltage != null && (
                          <span className="flex items-center space-x-1">
                            <Battery className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Điện áp pin: <strong className="font-mono text-slate-800">{Number(live.batteryVoltage).toFixed(2)}V</strong></span>
                          </span>
                        )}
                        {pose && typeof pose.x === 'number' && typeof pose.y === 'number' && (
                          <span className="flex items-center space-x-1">
                            <Activity className="w-3.5 h-3.5 text-sky-600" />
                            <span>Pose: <strong className="font-mono text-slate-800">({pose.x.toFixed(2)}, {pose.y.toFixed(2)}, yaw={(pose.yaw ?? pose.theta ?? 0).toFixed(2)})</strong></span>
                          </span>
                        )}
                        {(live?.currentMapId ?? robot.currentMapId) != null && (
                          <span>Map ID: <strong className="font-mono text-slate-700">#{live?.currentMapId ?? robot.currentMapId}</strong></span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 sm:text-right shrink-0">
                    <div>Cập nhật cuối:</div>
                    <div className="font-semibold text-slate-600">
                      {(live?.lastSeenAt || robot.lastSeenAt)
                        ? formatDateTime(live?.lastSeenAt || robot.lastSeenAt, true)
                        : 'Chưa ghi nhận'}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Modal Xác nhận Xóa Thành viên */}
      {memberToDelete && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={() => !isDeletingMember && setMemberToDelete(null)}
        >
          <div 
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 sm:p-7 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Nút đóng */}
            <button
              onClick={() => !isDeletingMember && setMemberToDelete(null)}
              disabled={isDeletingMember}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Icon cảnh báo */}
            <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center text-red-600 mx-auto mb-4 shadow-sm shadow-red-500/10">
              <UserMinus className="w-7 h-7" />
            </div>

            {/* Tiêu đề */}
            <div className="text-center mb-5">
              <h3 className="text-lg font-black text-slate-900">Xác nhận xóa thành viên</h3>
              <p className="text-xs text-slate-500 mt-1">
                Bạn có chắc chắn muốn xóa thành viên này khỏi ngôi nhà <span className="font-bold text-slate-700">"{selectedHouse.house.houseName}"</span>?
              </p>
            </div>

            {/* Thẻ thông tin thành viên muốn xóa */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 mb-4 flex items-center space-x-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 text-white font-extrabold text-base flex items-center justify-center shadow-md shadow-rose-500/20 shrink-0">
                {memberToDelete.displayName ? memberToDelete.displayName[0].toUpperCase() : 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center space-x-2">
                  <h4 className="text-sm font-extrabold text-slate-900 truncate">
                    {memberToDelete.displayName}
                  </h4>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                    {memberToDelete.role === 'OWNER' ? 'Chủ sở hữu' : 'Thành viên'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                  {memberToDelete.accountId 
                    ? `Tài khoản ID #${memberToDelete.accountId} • Đã liên kết` 
                    : 'Hồ sơ người trong nhà (Chưa liên kết tài khoản)'}
                </p>
                {memberToDelete.joinedAt && (
                  <p className="text-[10px] text-slate-400 mt-0.5 flex items-center space-x-1">
                    <Clock className="w-3 h-3 text-slate-400 inline" />
                    <span>Tham gia: {formatDateOnly(memberToDelete.joinedAt, true)}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Cảnh báo hệ quả */}
            <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-amber-900 text-xs mb-6 flex items-start space-x-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed">
                <p className="font-bold text-amber-950 mb-0.5">Lưu ý khi xóa:</p>
                Thành viên sẽ mất toàn bộ quyền truy cập nhà, hồ sơ nhận diện khuôn mặt sẽ bị vô hiệu hóa và robot sẽ không gửi cảnh báo an ninh tới người này nữa.
              </div>
            </div>

            {/* Các nút thao tác */}
            <div className="flex items-center space-x-3">
              <button
                type="button"
                disabled={isDeletingMember}
                onClick={() => setMemberToDelete(null)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isDeletingMember}
                onClick={handleConfirmDeleteMember}
                className="flex-1 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs shadow-lg shadow-red-600/25 flex items-center justify-center space-x-1.5 transition cursor-pointer disabled:opacity-60"
              >
                {isDeletingMember ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang xóa...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Xóa thành viên</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Xác nhận Thu hồi Lời mời */}
      {inviteToRevoke && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={() => !isRevokingInvite && setInviteToRevoke(null)}
        >
          <div 
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 sm:p-7 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Nút đóng */}
            <button
              onClick={() => !isRevokingInvite && setInviteToRevoke(null)}
              disabled={isRevokingInvite}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Icon cảnh báo */}
            <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 mx-auto mb-4 shadow-sm shadow-amber-500/10">
              <MailX className="w-7 h-7" />
            </div>

            {/* Tiêu đề */}
            <div className="text-center mb-5">
              <h3 className="text-lg font-black text-slate-900">Xác nhận thu hồi lời mời</h3>
              <p className="text-xs text-slate-500 mt-1">
                Bạn có chắc chắn muốn thu hồi lời mời tham gia ngôi nhà <span className="font-bold text-slate-700">"{selectedHouse.house.houseName}"</span>?
              </p>
            </div>

            {/* Thẻ thông tin lời mời muốn thu hồi */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 mb-4 flex items-center space-x-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white font-extrabold text-base flex items-center justify-center shadow-md shadow-amber-500/20 shrink-0">
                <Mail className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="text-sm font-extrabold text-slate-900 truncate">
                  {inviteToRevoke.invitedEmail}
                </h4>
                <div className="flex items-center space-x-2 mt-1">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                    Đang chờ chấp nhận
                  </span>
                  {inviteToRevoke.emailDeliveryStatus && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      inviteToRevoke.emailDeliveryStatus === 'SENT' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'
                    }`}>
                      Mail: {inviteToRevoke.emailDeliveryStatus}
                    </span>
                  )}
                </div>
                {inviteToRevoke.expiresAt && (
                  <p className="text-[10px] text-slate-400 mt-1.5 flex items-center space-x-1">
                    <Clock className="w-3 h-3 text-slate-400 inline" />
                    <span>Hạn lời mời: {formatDateOnly(inviteToRevoke.expiresAt, true)}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Cảnh báo hệ quả */}
            <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-amber-900 text-xs mb-6 flex items-start space-x-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed">
                <p className="font-bold text-amber-950 mb-0.5">Lưu ý khi thu hồi:</p>
                Liên kết tham gia đã gửi đến email này sẽ bị hủy bỏ ngay lập tức. Người nhận sẽ không thể sử dụng lời mời này để gia nhập ngôi nhà nữa.
              </div>
            </div>

            {/* Các nút thao tác */}
            <div className="flex items-center space-x-3">
              <button
                type="button"
                disabled={isRevokingInvite}
                onClick={() => setInviteToRevoke(null)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isRevokingInvite}
                onClick={handleConfirmRevokeInvite}
                className="flex-1 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs shadow-lg shadow-amber-600/25 flex items-center justify-center space-x-1.5 transition cursor-pointer disabled:opacity-60"
              >
                {isRevokingInvite ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang thu hồi...</span>
                  </>
                ) : (
                  <>
                    <MailX className="w-4 h-4" />
                    <span>Thu hồi lời mời</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Xác nhận Rời khỏi Ngôi nhà */}
      {isLeaveModalOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={() => !isLeavingHouse && setIsLeaveModalOpen(false)}
        >
          <div 
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 sm:p-7 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Nút đóng */}
            <button
              onClick={() => !isLeavingHouse && setIsLeaveModalOpen(false)}
              disabled={isLeavingHouse}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Icon cảnh báo */}
            <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center text-red-600 mx-auto mb-4 shadow-sm shadow-red-500/10">
              <LogOut className="w-7 h-7" />
            </div>

            {/* Tiêu đề */}
            <div className="text-center mb-5">
              <h3 className="text-lg font-black text-slate-900">Xác nhận rời khỏi ngôi nhà</h3>
              <p className="text-xs text-slate-500 mt-1">
                Bạn có chắc chắn muốn rời khỏi ngôi nhà <span className="font-bold text-slate-700">"{selectedHouse.house.houseName}"</span>?
              </p>
            </div>

            {/* Thẻ thông tin ngôi nhà */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 mb-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 font-bold">Tên ngôi nhà:</span>
                <span className="text-xs font-extrabold text-slate-900">{selectedHouse.house.houseName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 font-bold">Địa chỉ:</span>
                <span className="text-xs font-medium text-slate-700 truncate max-w-[200px]">{selectedHouse.house.address || 'Chưa cập nhật'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 font-bold">Vai trò hiện tại:</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700">Thành viên</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 font-bold">Tên hiển thị của bạn:</span>
                <span className="text-xs font-bold text-slate-800">{selectedHouse.membership.displayName}</span>
              </div>
            </div>

            {/* Cảnh báo hệ quả */}
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs mb-6 flex items-start space-x-2.5">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed">
                <p className="font-bold text-red-950 mb-0.5">Lưu ý khi rời nhà:</p>
                Bạn sẽ mất toàn bộ quyền truy cập vào thông tin ngôi nhà, thiết bị robot và các cảnh báo an ninh. Bạn sẽ cần được chủ nhà gửi lại lời mời mới để có thể tham gia lại.
              </div>
            </div>

            {/* Các nút thao tác */}
            <div className="flex items-center space-x-3">
              <button
                type="button"
                disabled={isLeavingHouse}
                onClick={() => setIsLeaveModalOpen(false)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isLeavingHouse}
                onClick={handleConfirmLeaveHouse}
                className="flex-1 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs shadow-lg shadow-red-600/25 flex items-center justify-center space-x-1.5 transition cursor-pointer disabled:opacity-60"
              >
                {isLeavingHouse ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang rời nhà...</span>
                  </>
                ) : (
                  <>
                    <LogOut className="w-4 h-4" />
                    <span>Rời khỏi nhà</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
