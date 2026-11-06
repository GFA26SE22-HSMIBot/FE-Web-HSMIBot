import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Bot,
  Cpu,
  Wifi,
  Battery,
  Compass,
  ShieldCheck,
  Home,
  Users,
  Bell,
  Sliders,
  Flame,
  User,
  Save,
  RotateCcw,
  Check,
  AlertTriangle,
  Search,
  Mail,
  Plus,
  Trash2,
  Clock,
  Activity,
  RefreshCw,
  Sparkles,
  ExternalLink,
  ShieldAlert,
  LoaderCircle,
  Eye,
  Lock,
  ArrowLeft,
  ChevronRight,
} from 'lucide-react';
import { Language } from '../../../types';
import { useAppTranslation } from '../../../i18n';
import {
  HouseDetail,
  houseApi,
  MemberView,
  HouseInvitationView,
  AwayModeView,
  UpdateAwayModeRequest,
  SensorThresholdView,
  SensorMetric,
  SensorThresholdWrite,
  RobotView,
  RobotStatus,
  robotApi,
  configurationSyncApi,
  ConfigurationStatus,
} from '../../../services';

interface SettingsViewProps {
  lang: Language;
  onLanguageChange?: (lang: Language) => void;
  onOpenProfile?: () => void;
  houses?: HouseDetail[];
  selectedHouse?: HouseDetail | null;
  onSelectHouse?: (house: HouseDetail) => void;
  onHouseUpdated?: (updatedHouse: HouseDetail) => void;
  onHouseLeft?: () => void;
  onOpenCreateHouse?: () => void;
  defaultSubTab?: string;
}

type SettingsCategory = 'robot' | 'house' | 'away' | 'sensors' | 'members' | 'language' | 'account' | null;

export const SettingsView: React.FC<SettingsViewProps> = ({
  lang,
  onLanguageChange,
  onOpenProfile,
  houses = [],
  selectedHouse = null,
  onSelectHouse = (_house: HouseDetail) => {},
  onHouseUpdated = (_updated: HouseDetail) => {},
  onHouseLeft = () => {},
  onOpenCreateHouse = () => {},
  defaultSubTab,
}) => {
  const { isVI, setLanguage, currentLang } = useAppTranslation();
  const vi = isVI;

  const houseId = selectedHouse?.house?.houseId ?? (selectedHouse as any)?.houseId ?? null;
  const isOwner =
    selectedHouse?.membership?.role?.toUpperCase() === 'OWNER' ||
    (selectedHouse as any)?.userRole?.toUpperCase() === 'OWNER' ||
    (selectedHouse as any)?.role?.toUpperCase() === 'OWNER' ||
    Boolean(!selectedHouse?.membership);

  // Active category: null shows Overview Directory (Windows 11 horizontal cards),
  // a string value shows the dedicated sub-page for that category.
  const [activeCategory, setActiveCategory] = useState<SettingsCategory>(
    defaultSubTab && ['robot', 'house', 'away', 'sensors', 'members', 'language', 'account'].includes(defaultSubTab)
      ? (defaultSubTab as SettingsCategory)
      : null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const showToast = (text: string, ok = true) => {
    setToastMessage({ text, ok });
    setTimeout(() => setToastMessage(null), 3000);
  };

  // =========================================================================
  // 1. ROBOT & TELEMETRY STATE (REAL)
  // =========================================================================
  const [robots, setRobots] = useState<RobotView[]>([]);
  const [robotStatuses, setRobotStatuses] = useState<RobotStatus[]>([]);
  const [syncStatus, setSyncStatus] = useState<ConfigurationStatus | null>(null);
  const [isLoadingRobots, setIsLoadingRobots] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const primaryRobot = robots[0] || null;
  const primaryStatus = robotStatuses.find(s => s.robotId === primaryRobot?.robotId) || robotStatuses[0] || null;

  const loadRobots = useCallback(async () => {
    if (!houseId) return;
    setIsLoadingRobots(true);
    try {
      const [robotList, statusList] = await Promise.all([
        robotApi.listHouseRobots(houseId).catch(() => []),
        robotApi.listHouseRobotStatus(houseId).catch(() => []),
      ]);
      setRobots(robotList);
      setRobotStatuses(statusList);

      const targetRobot = robotList[0];
      if (targetRobot) {
        const controller = new AbortController();
        try {
          const cfg = await configurationSyncApi.status(houseId, targetRobot.robotId, controller.signal);
          setSyncStatus(cfg);
        } catch {
          setSyncStatus(null);
        }
      }
    } catch {
      // ignore
    } finally {
      setIsLoadingRobots(false);
    }
  }, [houseId]);

  const handleSyncNow = async () => {
    if (!houseId || !primaryRobot || isSyncing || !isOwner) return;
    setIsSyncing(true);
    const controller = new AbortController();
    try {
      const res = await configurationSyncApi.sync(houseId, primaryRobot.robotId, controller.signal);
      setSyncStatus(res);
      showToast(vi ? 'Đã yêu cầu đồng bộ cấu hình với Robot (Sync Now)!' : 'Config sync requested with Robot!');
    } catch (err: any) {
      showToast(err.message || (vi ? 'Lỗi đồng bộ cấu hình' : 'Config sync failed'), false);
    } finally {
      setIsSyncing(false);
    }
  };

  // =========================================================================
  // 2. HOUSE PROFILE STATE (REAL)
  // =========================================================================
  const [houseName, setHouseName] = useState(selectedHouse?.house?.houseName || '');
  const [address, setAddress] = useState(selectedHouse?.house?.address || '');
  const [description, setDescription] = useState(selectedHouse?.house?.description || '');
  const [isSavingHouse, setIsSavingHouse] = useState(false);

  useEffect(() => {
    if (selectedHouse) {
      setHouseName(selectedHouse.house.houseName || '');
      setAddress(selectedHouse.house.address || '');
      setDescription(selectedHouse.house.description || '');
    }
  }, [selectedHouse]);

  const handleSaveHouse = async () => {
    if (!houseId || !isOwner) return;
    if (!houseName.trim()) {
      showToast(vi ? 'Tên ngôi nhà không được để trống.' : 'House name cannot be empty.', false);
      return;
    }
    setIsSavingHouse(true);
    try {
      const updated = await houseApi.updateHouse(houseId, {
        houseName: houseName.trim(),
        address: address.trim() || null,
        description: description.trim() || null,
      });
      if (selectedHouse) {
        const fullUpdated: HouseDetail = {
          ...selectedHouse,
          house: { ...selectedHouse.house, ...updated },
        };
        onHouseUpdated(fullUpdated);
      }
      showToast(vi ? 'Đã lưu thông tin ngôi nhà thành công!' : 'House profile updated successfully!');
    } catch (err: any) {
      showToast(err.message || (vi ? 'Không thể lưu thông tin nhà.' : 'Failed to update house.'), false);
    } finally {
      setIsSavingHouse(false);
    }
  };

  // =========================================================================
  // 3. AWAY MODE STATE (REAL)
  // =========================================================================
  const [awayMode, setAwayMode] = useState<AwayModeView | null>(null);
  const [isLoadingAway, setIsLoadingAway] = useState(false);
  const [isSavingAway, setIsSavingAway] = useState(false);
  const [awayEnabled, setAwayEnabled] = useState(false);
  const [awayStartTime, setAwayStartTime] = useState('08:00');
  const [awayEndTime, setAwayEndTime] = useState('18:00');
  const [awayMoveDetect, setAwayMoveDetect] = useState(true);
  const [awayIntrusionDetect, setAwayIntrusionDetect] = useState(true);
  const [awayFireDetect, setAwayFireDetect] = useState(true);
  const [awayNotification, setAwayNotification] = useState(true);

  const loadAwayMode = useCallback(async () => {
    if (!houseId) return;
    setIsLoadingAway(true);
    try {
      const data = await houseApi.getAwayMode(houseId);
      setAwayMode(data);
      if (data?.configuration) {
        setAwayEnabled(data.configuration.enabled);
        setAwayStartTime(data.configuration.startTime || '08:00');
        setAwayEndTime(data.configuration.endTime || '18:00');
        setAwayMoveDetect(data.configuration.movementDetectionEnabled ?? true);
        setAwayIntrusionDetect(data.configuration.intrusionDetectionEnabled ?? true);
        setAwayFireDetect(data.configuration.fireDetectionEnabled ?? true);
        setAwayNotification(data.configuration.notificationEnabled ?? true);
      }
    } catch {
      // AwayMode might not exist yet for this house
    } finally {
      setIsLoadingAway(false);
    }
  }, [houseId]);

  const handleSaveAwayMode = async () => {
    if (!houseId || !isOwner) return;
    setIsSavingAway(true);
    try {
      const payload: UpdateAwayModeRequest = {
        enabled: awayEnabled,
        startTime: awayStartTime || null,
        endTime: awayEndTime || null,
        timezone: 'Asia/Ho_Chi_Minh',
        movementDetectionEnabled: awayMoveDetect,
        intrusionDetectionEnabled: awayIntrusionDetect,
        fireDetectionEnabled: awayFireDetect,
        notificationEnabled: awayNotification,
      };
      const saved = await houseApi.updateAwayMode(houseId, payload);
      setAwayMode(saved);
      showToast(vi ? 'Đã cập nhật chế độ Vắng nhà (Away Mode)!' : 'Away Mode updated successfully!');
    } catch (err: any) {
      showToast(err.message || (vi ? 'Lỗi lưu Away Mode.' : 'Failed to update Away Mode.'), false);
    } finally {
      setIsSavingAway(false);
    }
  };

  // =========================================================================
  // 4. SENSOR THRESHOLDS STATE (REAL)
  // =========================================================================
  const [thresholds, setThresholds] = useState<SensorThresholdView[]>([]);
  const [metrics, setMetrics] = useState<Record<string, SensorMetric>>({});
  const [isLoadingSensors, setIsLoadingSensors] = useState(false);
  const [savingMetric, setSavingMetric] = useState<string | null>(null);
  const [thresholdEdits, setThresholdEdits] = useState<Record<string, SensorThresholdWrite>>({});

  const loadSensors = useCallback(async () => {
    if (!houseId) return;
    setIsLoadingSensors(true);
    try {
      const [metricData, threshData] = await Promise.all([
        houseApi.getSensorMetrics(houseId).catch(() => ({})),
        houseApi.getSensorThresholds(houseId).catch(() => []),
      ]);
      setMetrics(metricData);
      setThresholds(threshData);

      const initialEdits: Record<string, SensorThresholdWrite> = {};
      threshData.forEach(t => {
        initialEdits[t.metricType] = {
          warningThreshold: t.configuration.warningThreshold,
          criticalThreshold: t.configuration.criticalThreshold,
          unit: t.configuration.unit,
          enabled: t.configuration.enabled,
        };
      });
      setThresholdEdits(initialEdits);
    } catch {
      // ignore
    } finally {
      setIsLoadingSensors(false);
    }
  }, [houseId]);

  const handleSaveThreshold = async (metricType: string) => {
    if (!houseId || !isOwner || !thresholdEdits[metricType]) return;
    setSavingMetric(metricType);
    try {
      const saved = await houseApi.updateSensorThreshold(houseId, metricType, thresholdEdits[metricType]);
      setThresholds(prev => prev.map(t => (t.metricType === metricType ? saved : t)));
      showToast(vi ? `Đã lưu ngưỡng cảm biến ${metricType}!` : `Threshold for ${metricType} saved!`);
    } catch (err: any) {
      showToast(err.message || (vi ? 'Lỗi lưu ngưỡng cảm biến.' : 'Failed to save threshold.'), false);
    } finally {
      setSavingMetric(null);
    }
  };

  const [isSavingAllSensors, setIsSavingAllSensors] = useState(false);

  const handleSaveAllSensors = async () => {
    if (!houseId || !isOwner) return;
    setIsSavingAllSensors(true);
    try {
      const metrics = Object.keys(thresholdEdits);
      for (const m of metrics) {
        const saved = await houseApi.updateSensorThreshold(houseId, m, thresholdEdits[m]);
        setThresholds(prev => prev.map(t => (t.metricType === m ? saved : t)));
      }
      showToast(vi ? 'Đã lưu toàn bộ ngưỡng cảm biến!' : 'All sensor thresholds saved!');
    } catch (err: any) {
      showToast(err.message || (vi ? 'Lỗi lưu ngưỡng cảm biến.' : 'Failed to save thresholds.'), false);
    } finally {
      setIsSavingAllSensors(false);
    }
  };

  // =========================================================================
  // 5. MEMBERS & INVITATIONS STATE (REAL)
  // =========================================================================
  const [members, setMembers] = useState<MemberView[]>([]);
  const [invitations, setInvitations] = useState<HouseInvitationView[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);

  const loadMembers = useCallback(async () => {
    if (!houseId) return;
    setIsLoadingMembers(true);
    try {
      const [memPage, invPage] = await Promise.all([
        houseApi.listHouseMembers(houseId).catch(() => ({ items: [] })),
        houseApi.listHouseInvitations(houseId).catch(() => ({ items: [] })),
      ]);
      setMembers(memPage.items || []);
      setInvitations(invPage.items || []);
    } catch {
      // ignore
    } finally {
      setIsLoadingMembers(false);
    }
  }, [houseId]);

  const handleInviteMember = async () => {
    if (!houseId || !isOwner || !inviteEmail.trim()) return;
    setIsInviting(true);
    try {
      await houseApi.inviteMember(houseId, { email: inviteEmail.trim() });
      setInviteEmail('');
      showToast(vi ? 'Đã gửi lời mời tham gia qua email!' : 'Invitation sent via email!');
      await loadMembers();
    } catch (err: any) {
      showToast(err.message || (vi ? 'Không thể gửi lời mời.' : 'Failed to send invitation.'), false);
    } finally {
      setIsInviting(false);
    }
  };

  const handleRevokeInvite = async (invitationId: number) => {
    if (!houseId || !isOwner) return;
    try {
      await houseApi.revokeInvitation(houseId, invitationId);
      showToast(vi ? 'Đã thu hồi lời mời thành công.' : 'Invitation revoked.');
      await loadMembers();
    } catch (err: any) {
      showToast(err.message || (vi ? 'Không thể thu hồi lời mời.' : 'Failed to revoke invite.'), false);
    }
  };

  // Load all data on mount or when houseId changes
  useEffect(() => {
    void loadRobots();
    void loadAwayMode();
    void loadSensors();
    void loadMembers();
  }, [loadRobots, loadAwayMode, loadSensors, loadMembers]);

  // Periodic poll for robot status (every 4 seconds while on Settings tab)
  useEffect(() => {
    if (!houseId) return;
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        robotApi.listHouseRobotStatus(houseId).then(setRobotStatuses).catch(() => {});
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [houseId]);

  // Search filter for Left Navigation items
  const filteredCategories = useMemo(() => {
    const list: { id: SettingsCategory; label: string; icon: string; badge?: string; desc: string }[] = [
      {
        id: 'robot',
        label: vi ? 'Robot & Phần cứng' : 'Robot & Hardware',
        icon: '🤖',
        badge: primaryStatus?.online ? (vi ? 'Online' : 'Online') : (vi ? 'Offline' : 'Offline'),
        desc: vi ? 'Trạng thái MQTT, pin, định vị map, sync' : 'MQTT status, battery, pose, sync',
      },
      {
        id: 'house',
        label: vi ? 'Hồ sơ Ngôi nhà' : 'House Profile',
        icon: '🏡',
        badge: isOwner ? (vi ? 'Chủ nhà' : 'Owner') : (vi ? 'Thành viên' : 'Member'),
        desc: vi ? 'Tên nhà, địa chỉ, chuyển đổi không gian' : 'House name, address, switch spaces',
      },
      {
        id: 'away',
        label: vi ? 'Chế độ Vắng nhà' : 'Away Mode',
        icon: '🛡️',
        badge: awayEnabled ? (vi ? 'Đang bật' : 'Enabled') : (vi ? 'Tắt' : 'Disabled'),
        desc: vi ? 'Lịch tự động tuần tra & cảnh báo đột nhập' : 'Auto patrol schedule & intrusion alert',
      },
      {
        id: 'sensors',
        label: vi ? 'Ngưỡng Cảm Biến' : 'Sensor Thresholds',
        icon: '⚠️',
        badge: `${thresholds.length} ${vi ? 'cảm biến' : 'sensors'}`,
        desc: vi ? 'Khí gas, khói, CO, nhiệt độ, độ ẩm' : 'Gas, smoke, CO, temp, humidity',
      },
      {
        id: 'members',
        label: vi ? 'Thành viên & Lời mời' : 'Members & Invites',
        icon: '👥',
        badge: `${members.length} ${vi ? 'người' : 'members'}`,
        desc: vi ? 'Quản lý người trong nhà và gửi lời mời' : 'Manage family members & invitations',
      },
      {
        id: 'language',
        label: vi ? 'Ngôn ngữ hiển thị' : 'Display Language',
        icon: '🌐',
        badge: (lang || currentLang) === 'vi' ? '🇻🇳 Tiếng Việt' : '🇺🇸 English',
        desc: vi ? 'Lựa chọn ngôn ngữ giao diện (Tiếng Việt hoặc English)' : 'Interface language (Vietnamese or English)',
      },
      {
        id: 'account',
        label: vi ? 'Tài khoản & Bảo mật' : 'Account & Security',
        icon: '👤',
        desc: vi ? 'Hồ sơ cá nhân, mật khẩu, xác thực' : 'User profile, password, security',
      },
    ];

    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(item => item.label.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q));
  }, [vi, primaryStatus?.online, isOwner, awayEnabled, thresholds.length, members.length, lang, currentLang, searchQuery]);

  const handleSelectLanguage = (newLang: Language) => {
    setLanguage(newLang);
    onLanguageChange?.(newLang);
    showToast(newLang === 'vi' ? 'Đã đổi ngôn ngữ sang Tiếng Việt' : 'Switched language to English');
  };

  const currentCategoryItem = useMemo(() => {
    return filteredCategories.find(c => c.id === activeCategory) || null;
  }, [filteredCategories, activeCategory]);

  return (
    <div className="flex-1 min-h-screen bg-slate-50 text-slate-800 antialiased p-4 sm:p-6 pb-24">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-6 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-2xl flex items-center space-x-2.5 animate-in fade-in slide-in-from-top-2 border border-slate-700">
          {toastMessage.ok ? (
            <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">✓</span>
          ) : (
            <span className="w-5 h-5 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center font-bold">✕</span>
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Header - Only displayed on main overview directory */}
        {activeCategory === null && (
          <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
            <div className="flex items-center space-x-3.5">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-xs text-xl">
                ⚙️
              </div>
              <div>
                <div className="flex items-center space-x-2.5">
                  <h1 className="text-base font-extrabold text-slate-900">
                    {vi ? 'Cài Đặt Hệ Thống & Không Gian Nhà' : 'System & House Settings'}
                  </h1>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                    isOwner ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-purple-50 text-purple-700 border-purple-200'
                  }`}>
                    {isOwner ? (vi ? 'Chủ Nhà (OWNER)' : 'Owner') : (vi ? 'Thành Viên (MEMBER)' : 'Member')}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 font-medium">
                  {selectedHouse ? selectedHouse.house.houseName : (vi ? 'Chọn ngôi nhà để quản lý' : 'Select a house to manage')} · {vi ? 'Dữ liệu thời gian thực đồng bộ với Robot và Backend' : 'Live telemetry synced with Robot & Backend'}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => {
                  void loadRobots();
                  void loadAwayMode();
                  void loadSensors();
                  void loadMembers();
                  showToast(vi ? 'Đã làm mới dữ liệu cài đặt!' : 'Settings refreshed!');
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center space-x-1.5 transition shadow-2xs cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{vi ? 'Làm mới' : 'Refresh'}</span>
              </button>
            </div>
          </div>
        )}

        {activeCategory === null ? (
          /* ========================================================= */
          /* WINDOWS 11 OVERVIEW DIRECTORY (HORIZONTAL CARDS)          */
          /* ========================================================= */
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Top Search Bar & Info */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
              <div className="relative flex-1 max-w-xl">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder={vi ? 'Tìm kiếm danh mục cài đặt (vd: Robot, Cảm biến, Vắng nhà...)' : 'Find a setting (e.g. Robot, Sensors, Away mode...)'}
                  className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200/90 rounded-2xl text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition shadow-2xs"
                />
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              </div>

              {!isOwner && (
                <div className="px-3.5 py-2 bg-amber-50 rounded-xl border border-amber-200/80 text-[11px] text-amber-800 font-medium flex items-center space-x-2 self-start sm:self-auto">
                  <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>{vi ? 'Chế độ xem Thành viên (chỉ đọc)' : 'Member view (read-only)'}</span>
                </div>
              )}
            </div>

            {/* 3 Quick Hero Cards (như 3 ô preview nền themes trong Windows 11) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Hero 1: Robot */}
              <div
                onClick={() => setActiveCategory('robot')}
                className="p-4 bg-white hover:bg-blue-50/40 rounded-2xl border border-slate-200/90 hover:border-blue-300 transition cursor-pointer shadow-2xs group flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-xl group-hover:scale-110 transition">
                    🤖
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    primaryStatus?.online ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}>
                    {primaryStatus?.online ? (vi ? 'MQTT Online' : 'MQTT Online') : (vi ? 'Ngoại tuyến' : 'Offline')}
                  </span>
                </div>
                <div className="mt-3">
                  <h3 className="text-xs font-extrabold text-slate-900 group-hover:text-blue-600 transition">
                    {primaryRobot?.robotName || (vi ? 'Robot HSMIBot' : 'HSMIBot Robot')}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                    🔋 {primaryStatus?.batteryLevel != null ? `${primaryStatus.batteryLevel}%` : '—'} · {primaryStatus?.batteryVoltage != null ? `${primaryStatus.batteryVoltage}V` : '25.2V'}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold text-blue-600">
                  <span>{vi ? 'Xem thông số & đồng bộ' : 'View telemetry & sync'}</span>
                  <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
                </div>
              </div>

              {/* Hero 2: Away Mode */}
              <div
                onClick={() => setActiveCategory('away')}
                className="p-4 bg-white hover:bg-amber-50/40 rounded-2xl border border-slate-200/90 hover:border-amber-300 transition cursor-pointer shadow-2xs group flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center text-xl group-hover:scale-110 transition">
                    🛡️
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    awayEnabled ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}>
                    {awayEnabled ? (vi ? 'Đang kích hoạt' : 'Armed') : (vi ? 'Đang tắt' : 'Disarmed')}
                  </span>
                </div>
                <div className="mt-3">
                  <h3 className="text-xs font-extrabold text-slate-900 group-hover:text-amber-700 transition">
                    {vi ? 'Chế Độ Vắng Nhà' : 'Away Mode'}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {awayEnabled
                      ? (vi ? 'Bảo vệ: Khí Gas, Khói, Chuyển động' : 'Active: Gas, Smoke, Motion')
                      : (vi ? 'Chưa kích hoạt lịch giám sát' : 'No active schedule')}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold text-amber-700">
                  <span>{vi ? 'Cấu hình bảo vệ' : 'Configure security'}</span>
                  <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
                </div>
              </div>

              {/* Hero 3: Sensors */}
              <div
                onClick={() => setActiveCategory('sensors')}
                className="p-4 bg-white hover:bg-rose-50/40 rounded-2xl border border-slate-200/90 hover:border-rose-300 transition cursor-pointer shadow-2xs group flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center text-xl group-hover:scale-110 transition">
                    ⚠️
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                    {thresholds.length} {vi ? 'Ngưỡng' : 'Thresholds'}
                  </span>
                </div>
                <div className="mt-3">
                  <h3 className="text-xs font-extrabold text-slate-900 group-hover:text-rose-700 transition">
                    {vi ? 'Cảm Biến An Toàn' : 'Safety Sensors'}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {vi ? 'Gas (PPM) · Khói (PPM) · CO · Nhiệt độ' : 'Gas (PPM) · Smoke · CO · Temp'}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold text-rose-700">
                  <span>{vi ? 'Chỉnh ngưỡng báo động' : 'Edit alarm thresholds'}</span>
                  <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
                </div>
              </div>
            </div>

            {/* Section Title */}
            <div className="pt-2">
              <h2 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider px-1">
                {vi ? 'Tất Cả Danh Mục Cài Đặt (Bấm Để Mở Trang Riêng)' : 'All Settings Categories (Click to Open Dedicated Page)'}
              </h2>
            </div>

            {/* List of Horizontal Bars / Rows (Windows 11 List Style) */}
            <div className="space-y-2.5">
              {filteredCategories.map(item => (
                <div
                  key={item.id}
                  onClick={() => setActiveCategory(item.id as SettingsCategory)}
                  className="w-full bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-blue-400/80 rounded-2xl p-4 sm:p-5 flex items-center justify-between transition cursor-pointer shadow-2xs group"
                >
                  <div className="flex items-center space-x-4 min-w-0">
                    <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0 transition group-hover:scale-105 bg-slate-100 border border-slate-200">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2.5">
                        <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-600 transition truncate">
                          {item.label}
                        </h3>
                        {item.badge && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-1 truncate">
                        {item.desc}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 pl-3 shrink-0">
                    <span className="text-xs font-bold text-slate-400 group-hover:text-blue-600 transition hidden sm:inline">
                      {vi ? 'Xem chi tiết' : 'Details'}
                    </span>
                    <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-1 transition" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* ========================================================= */
          /* DEDICATED SUB-PAGE (PAGE RIÊNG CHO TỪNG MỤC)               */
          /* ========================================================= */
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Sub-page Navigation Header (Windows 11 Drill-down Back Bar) */}
            <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
              <div className="flex items-center space-x-3.5">
                <button
                  type="button"
                  onClick={() => setActiveCategory(null)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-xs font-extrabold flex items-center space-x-1.5 transition cursor-pointer border border-slate-200 hover:border-blue-200 shadow-2xs"
                  title={vi ? 'Quay lại danh sách Cài đặt' : 'Back to Settings list'}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{vi ? 'Cài đặt' : 'Settings'}</span>
                </button>

                <span className="text-slate-300 font-bold text-sm">/</span>

                <div>
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center space-x-2">
                    <span>{currentCategoryItem?.icon}</span>
                    <span>{currentCategoryItem?.label}</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {currentCategoryItem?.desc}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeCategory === 'robot' && isOwner && primaryRobot && (
                  <button
                    type="button"
                    onClick={handleSyncNow}
                    disabled={isSyncing}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition flex items-center space-x-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSyncing ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                    <span>{vi ? 'Đồng bộ (Sync Now)' : 'Sync Now'}</span>
                  </button>
                )}

                {activeCategory === 'house' && isOwner && (
                  <button
                    type="button"
                    onClick={handleSaveHouse}
                    disabled={isSavingHouse}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition flex items-center space-x-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSavingHouse ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{isSavingHouse ? (vi ? 'Đang lưu...' : 'Saving...') : (vi ? 'Lưu Thông Tin Nhà' : 'Save House')}</span>
                  </button>
                )}

                {activeCategory === 'away' && isOwner && (
                  <button
                    type="button"
                    onClick={handleSaveAwayMode}
                    disabled={isSavingAway}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition flex items-center space-x-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSavingAway ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{isSavingAway ? (vi ? 'Đang lưu...' : 'Saving...') : (vi ? 'Lưu Cài Đặt Vắng Nhà' : 'Save Away Settings')}</span>
                  </button>
                )}

                {activeCategory === 'sensors' && isOwner && (
                  <button
                    type="button"
                    onClick={handleSaveAllSensors}
                    disabled={isSavingAllSensors}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition flex items-center space-x-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSavingAllSensors ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{isSavingAllSensors ? (vi ? 'Đang lưu...' : 'Saving...') : (vi ? 'Lưu Toàn Bộ Ngưỡng' : 'Save All Thresholds')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    void loadRobots();
                    void loadAwayMode();
                    void loadSensors();
                    void loadMembers();
                    showToast(vi ? 'Đã làm mới dữ liệu!' : 'Refreshed!');
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center space-x-1.5 transition shadow-2xs cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{vi ? 'Làm mới' : 'Refresh'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveCategory(null)}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  {vi ? 'Xong & Quay lại' : 'Done & Return'}
                </button>
              </div>
            </div>

            {/* Dedicated Content in 100% Full Width */}
            <main className="space-y-6">

            {/* --------------------------------------------------------- */}
            {/* 1. ROBOT & HARDWARE PARAMETERS (REAL)                     */}
            {/* --------------------------------------------------------- */}
            {activeCategory === 'robot' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6">
                  {!primaryRobot ? (
                    <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500">
                      {vi ? 'Chưa có Robot nào được gán cho ngôi nhà này.' : 'No robot currently assigned to this house.'}
                    </div>
                  ) : (
                    <>
                      {/* Identity & Network Status */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80">
                          <span className="text-[11px] font-semibold text-slate-400 block">{vi ? 'Tên Robot' : 'Robot Name'}</span>
                          <span className="text-xs font-extrabold text-slate-800 font-mono mt-1 block truncate">
                            {primaryRobot.robotName}
                          </span>
                        </div>

                        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80">
                          <span className="text-[11px] font-semibold text-slate-400 block">{vi ? 'Số Serial' : 'Serial Number'}</span>
                          <span className="text-xs font-bold text-slate-800 font-mono mt-1 block truncate">
                            {primaryRobot.serialNumber}
                          </span>
                        </div>

                        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80">
                          <span className="text-[11px] font-semibold text-slate-400 block">{vi ? 'Trạng thái MQTT' : 'MQTT Status'}</span>
                          <span className={`text-xs font-extrabold mt-1 inline-flex items-center space-x-1 ${
                            primaryStatus?.online ? 'text-emerald-600' : 'text-rose-600'
                          }`}>
                            <span className={`w-2 h-2 rounded-full ${primaryStatus?.online ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                            <span>{primaryStatus?.online ? (vi ? 'ONLINE (Trực tuyến)' : 'ONLINE') : (vi ? 'OFFLINE (Mất kết nối)' : 'OFFLINE')}</span>
                          </span>
                        </div>

                        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80">
                          <span className="text-[11px] font-semibold text-slate-400 block">{vi ? 'Nguồn dữ liệu' : 'Data Source'}</span>
                          <span className="text-xs font-extrabold text-slate-800 font-mono mt-1 block">
                            {primaryStatus?.source || 'DATABASE'}
                          </span>
                        </div>
                      </div>

                      {/* Battery & Power Readings */}
                      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <Battery className="w-4 h-4 text-blue-600" />
                            <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                              {vi ? 'Điện Áp & Tỷ Lệ Pin Thực Tế' : 'Live Battery Telemetry'}
                            </h3>
                          </div>
                          <span className="font-mono text-sm font-extrabold text-blue-600 bg-white px-2.5 py-0.5 rounded-lg border border-slate-200 shadow-2xs">
                            {primaryStatus?.batteryLevel != null ? `${primaryStatus.batteryLevel}%` : '—'}
                          </span>
                        </div>

                        {/* Battery Progress Visualizer */}
                        <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden p-0.5">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              (primaryStatus?.batteryLevel ?? 0) > 50
                                ? 'bg-emerald-500'
                                : (primaryStatus?.batteryLevel ?? 0) > 20
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, primaryStatus?.batteryLevel ?? 0))}%` }}
                          />
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-1">
                          <div>
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Điện áp đo được' : 'Voltage'}</span>
                            <span className="font-bold font-mono text-slate-800">
                              {primaryStatus?.batteryVoltage != null ? `${primaryStatus.batteryVoltage} V` : '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Điện áp thô' : 'Raw Millivolts'}</span>
                            <span className="font-bold font-mono text-slate-800">
                              {primaryStatus?.batteryMillivolts != null ? `${primaryStatus.batteryMillivolts} mV` : '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-400 block">{vi ? 'Tín hiệu gần nhất' : 'Last Reported'}</span>
                            <span className="font-bold font-mono text-slate-800 truncate block">
                              {primaryStatus?.lastSeenAt
                                ? new Date(primaryStatus.lastSeenAt).toLocaleTimeString('vi-VN')
                                : '—'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Localization & Pose in Map Frame */}
                      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                        <div className="flex items-center space-x-2">
                          <Compass className="w-4 h-4 text-indigo-600" />
                          <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                            {vi ? 'Tọa Độ Định Vị SLAM (Frame Map)' : 'SLAM Map-Frame Pose'}
                          </h3>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">Tọa độ X</span>
                            <span className="font-extrabold font-mono text-slate-900 mt-0.5 block">
                              {primaryStatus?.pose?.x != null ? `${primaryStatus.pose.x.toFixed(3)} m` : '—'}
                            </span>
                          </div>
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">Tọa độ Y</span>
                            <span className="font-extrabold font-mono text-slate-900 mt-0.5 block">
                              {primaryStatus?.pose?.y != null ? `${primaryStatus.pose.y.toFixed(3)} m` : '—'}
                            </span>
                          </div>
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">Góc quay Yaw</span>
                            <span className="font-extrabold font-mono text-slate-900 mt-0.5 block">
                              {primaryStatus?.pose?.yaw != null
                                ? `${(primaryStatus.pose.yaw * (180 / Math.PI)).toFixed(1)}°`
                                : '—'}
                            </span>
                          </div>
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                            <span className="text-[11px] text-slate-400 block">Độ trễ gói tin</span>
                            <span className="font-extrabold font-mono text-slate-900 mt-0.5 block">
                              {primaryStatus?.pose?.ageMs != null ? `${primaryStatus.pose.ageMs} ms` : '—'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* ROS 2 Motor & Graph Status */}
                      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                        <div className="flex items-center space-x-2">
                          <Activity className="w-4 h-4 text-emerald-600" />
                          <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                            {vi ? 'Trạng Thái Động Cơ & Đồ Thị ROS 2' : 'ROS 2 Graph & Motor State'}
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between">
                            <span className="text-slate-600 font-semibold">ROS2 Graph Ready:</span>
                            <span className={`font-mono font-bold ${primaryStatus?.navigation?.graphReady ? 'text-emerald-600' : 'text-slate-400'}`}>
                              {primaryStatus?.navigation?.graphReady ? 'SẴN SÀNG' : 'CHỜ'}
                            </span>
                          </div>

                          <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between">
                            <span className="text-slate-600 font-semibold">Motor Armed:</span>
                            <span className="font-mono font-bold text-slate-700">
                              {primaryStatus?.navigation?.armed ? 'ARMED' : 'IDLE'}
                            </span>
                          </div>

                          <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between">
                            <span className="text-slate-600 font-semibold">Motor Faulted:</span>
                            <span className={`font-mono font-bold ${primaryStatus?.navigation?.faulted ? 'text-rose-600' : 'text-emerald-600'}`}>
                              {primaryStatus?.navigation?.faulted ? 'LỖI' : 'OK'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Configuration Sync Status */}
                      {syncStatus && (
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                              <RefreshCw className="w-4 h-4 text-blue-600" />
                              <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                                {vi ? 'Đồng Bộ Cấu Hình Robot (World Model)' : 'World Model Configuration Sync'}
                              </h3>
                            </div>
                            <span className="text-xs font-extrabold font-mono bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-lg">
                              {syncStatus.status}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                            <div>
                              <span className="text-[11px] text-slate-400 block">{vi ? 'Bản cấu hình Backend' : 'Desired Version'}</span>
                              <span className="font-bold font-mono text-slate-900">v{syncStatus.desiredVersion}</span>
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-400 block">{vi ? 'Robot đã nạp' : 'Applied Version'}</span>
                              <span className="font-bold font-mono text-slate-900">v{syncStatus.appliedVersion ?? '—'}</span>
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-400 block">{vi ? 'Đồng bộ lần cuối' : 'Last Synced At'}</span>
                              <span className="font-bold font-mono text-slate-900 truncate block">
                                {syncStatus.lastSyncAt ? new Date(syncStatus.lastSyncAt).toLocaleString('vi-VN') : '—'}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* --------------------------------------------------------- */}
            {/* 2. HOUSE PROFILE (REAL)                                   */}
            {/* --------------------------------------------------------- */}
            {activeCategory === 'house' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6">
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1.5">
                        {vi ? 'Tên ngôi nhà *' : 'House Name *'}
                      </label>
                      <input
                        type="text"
                        value={houseName}
                        disabled={!isOwner}
                        onChange={e => setHouseName(e.target.value)}
                        placeholder={vi ? 'Nhập tên ngôi nhà...' : 'Enter house name...'}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1.5">
                        {vi ? 'Địa chỉ' : 'Address'}
                      </label>
                      <input
                        type="text"
                        value={address}
                        disabled={!isOwner}
                        onChange={e => setAddress(e.target.value)}
                        placeholder={vi ? 'Nhập địa chỉ nhà...' : 'Enter house address...'}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1.5">
                        {vi ? 'Mô tả không gian' : 'Description'}
                      </label>
                      <textarea
                        rows={3}
                        value={description}
                        disabled={!isOwner}
                        onChange={e => setDescription(e.target.value)}
                        placeholder={vi ? 'Mô tả ngắn gọn về căn hộ hoặc biệt thự...' : 'Brief description of the space...'}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition disabled:opacity-60"
                      />
                    </div>
                  </div>

                  {/* Switch House Spaces */}
                  {houses.length > 0 && (
                    <div className="pt-4 border-t border-slate-100 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">
                          {vi ? `Danh sách các ngôi nhà bạn tham gia (${houses.length})` : `Your Houses (${houses.length})`}
                        </span>
                        <button
                          type="button"
                          onClick={onOpenCreateHouse}
                          className="px-3 py-1.5 rounded-lg border border-blue-200 text-blue-700 bg-blue-50 hover:bg-blue-100 text-xs font-bold transition flex items-center space-x-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{vi ? 'Tạo nhà mới' : 'New House'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {houses.map(h => (
                          <div
                            key={h.house.houseId}
                            onClick={() => onSelectHouse(h)}
                            className={`p-3.5 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                              h.house.houseId === houseId
                                ? 'bg-blue-50 border-blue-400 shadow-2xs'
                                : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            <div className="flex items-center space-x-2.5 min-w-0">
                              <span className="text-base">🏡</span>
                              <div className="min-w-0">
                                <h4 className="text-xs font-bold text-slate-900 truncate">{h.house.houseName}</h4>
                                <p className="text-[10px] text-slate-500 truncate">{h.house.address || (vi ? 'Chưa có địa chỉ' : 'No address')}</p>
                              </div>
                            </div>
                            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                              h.membership?.role === 'OWNER' ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-700'
                            }`}>
                              {h.membership?.role === 'OWNER' ? (vi ? 'Chủ nhà' : 'Owner') : (vi ? 'Thành viên' : 'Member')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* --------------------------------------------------------- */}
            {/* 3. AWAY MODE (REAL)                                       */}
            {/* --------------------------------------------------------- */}
            {activeCategory === 'away' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6">
                  {/* Master Toggle */}
                  <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200/80 flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-amber-950">
                        {vi ? 'Kích hoạt Chế độ Vắng Nhà' : 'Enable Away Mode'}
                      </h3>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        {vi
                          ? 'Khi bật, hệ thống sẽ thực thi các kiểm tra an ninh nghiêm ngặt'
                          : 'When enabled, high-priority intrusion sensors are armed'}
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={awayEnabled}
                        disabled={!isOwner}
                        onChange={e => setAwayEnabled(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
                    </label>
                  </div>

                  {/* Active Hours */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      {vi ? 'Khung Giờ Kích Hoạt Tự Động' : 'Active Time Window'}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {vi ? 'Giờ bắt đầu' : 'Start Time'}
                        </label>
                        <input
                          type="time"
                          value={awayStartTime}
                          disabled={!isOwner}
                          onChange={e => setAwayStartTime(e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {vi ? 'Giờ kết thúc' : 'End Time'}
                        </label>
                        <input
                          type="time"
                          value={awayEndTime}
                          disabled={!isOwner}
                          onChange={e => setAwayEndTime(e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 4 Security Triggers */}
                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      {vi ? 'Các Loại Cảnh Báo Kích Hoạt' : 'Armed Alert Triggers'}
                    </h3>

                    <div className="space-y-2.5">
                      <label className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/80 cursor-pointer">
                        <div>
                          <span className="text-xs font-bold text-slate-800 block">
                            {vi ? 'Cảnh báo phát hiện chuyển động' : 'Movement Detection'}
                          </span>
                          <span className="text-[11px] text-slate-500 block">
                            {vi ? 'Phát hiện đối tượng di chuyển bất thường trong các phòng' : 'Alert on unusual movement inside rooms'}
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={awayMoveDetect}
                          disabled={!isOwner}
                          onChange={e => setAwayMoveDetect(e.target.checked)}
                          className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                        />
                      </label>

                      <label className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/80 cursor-pointer">
                        <div>
                          <span className="text-xs font-bold text-slate-800 block">
                            {vi ? 'Cảnh báo xâm nhập vùng cấm' : 'Intrusion Detection'}
                          </span>
                          <span className="text-[11px] text-slate-500 block">
                            {vi ? 'Cảnh báo tức thì khi có người bước vào các phân vùng KEEP_OUT' : 'Immediate alert on KEEP_OUT zone entry'}
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={awayIntrusionDetect}
                          disabled={!isOwner}
                          onChange={e => setAwayIntrusionDetect(e.target.checked)}
                          className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                        />
                      </label>

                      <label className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/80 cursor-pointer">
                        <div>
                          <span className="text-xs font-bold text-slate-800 block">
                            {vi ? 'Cảnh báo cháy & rò rỉ khí độc' : 'Fire & Smoke Detection'}
                          </span>
                          <span className="text-[11px] text-slate-500 block">
                            {vi ? 'Ưu tiên cao nhất khi cảm biến khói/nhiệt/gas vượt ngưỡng' : 'Highest priority alarm on thermal/smoke breach'}
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={awayFireDetect}
                          disabled={!isOwner}
                          onChange={e => setAwayFireDetect(e.target.checked)}
                          className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                        />
                      </label>

                      <label className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/80 cursor-pointer">
                        <div>
                          <span className="text-xs font-bold text-slate-800 block">
                            {vi ? 'Gửi thông báo đẩy đến điện thoại thành viên' : 'Push Notifications to Members'}
                          </span>
                          <span className="text-[11px] text-slate-500 block">
                            {vi ? 'Gửi thông báo tức thì đến ứng dụng di động của tất cả thành viên' : 'Deliver notifications to all member devices'}
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={awayNotification}
                          disabled={!isOwner}
                          onChange={e => setAwayNotification(e.target.checked)}
                          className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* --------------------------------------------------------- */}
            {/* 4. SENSOR THRESHOLDS (REAL)                                */}
            {/* --------------------------------------------------------- */}
            {activeCategory === 'sensors' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6">
                  {thresholds.length === 0 ? (
                    <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500">
                      {vi ? 'Chưa có cấu hình ngưỡng cảm biến nào.' : 'No sensor thresholds configured.'}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {thresholds.map(thresh => {
                        const m = thresh.metricType;
                        const edit = thresholdEdits[m] || thresh.configuration;
                        const isSavingThis = savingMetric === m;

                        return (
                          <div
                            key={thresh.thresholdId}
                            className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-2.5">
                                <span className="text-lg">
                                  {m.includes('GAS') ? '⛽' : m.includes('SMOKE') ? '💨' : m.includes('CO') ? '☣️' : m.includes('TEMP') ? '🌡️' : '💧'}
                                </span>
                                <div>
                                  <h3 className="text-xs font-extrabold text-slate-900 font-mono">{m}</h3>
                                  <span className="text-[10px] text-slate-500">{vi ? 'Đơn vị đo:' : 'Unit:'} {edit.unit}</span>
                                </div>
                              </div>

                              <div className="flex items-center space-x-3">
                                <label className="flex items-center space-x-1.5 text-xs text-slate-600 font-semibold cursor-pointer">
                                  <span>{vi ? 'Kích hoạt' : 'Enabled'}</span>
                                  <input
                                    type="checkbox"
                                    checked={edit.enabled}
                                    disabled={!isOwner}
                                    onChange={e => {
                                      setThresholdEdits(prev => ({
                                        ...prev,
                                        [m]: { ...edit, enabled: e.target.checked },
                                      }));
                                    }}
                                    className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                                  />
                                </label>

                                {isOwner && (
                                  <button
                                    type="button"
                                    onClick={() => handleSaveThreshold(m)}
                                    disabled={isSavingThis}
                                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition flex items-center space-x-1 shadow-2xs cursor-pointer disabled:opacity-50"
                                  >
                                    {isSavingThis ? <LoaderCircle className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                                    <span>{vi ? 'Lưu' : 'Save'}</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                              <div>
                                <label className="block text-[11px] font-semibold text-amber-700 mb-1">
                                  {vi ? 'Ngưỡng cảnh báo (Warning)' : 'Warning Threshold'}
                                </label>
                                <div className="flex items-center space-x-2">
                                  <input
                                    type="number"
                                    value={edit.warningThreshold}
                                    disabled={!isOwner}
                                    onChange={e => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setThresholdEdits(prev => ({
                                        ...prev,
                                        [m]: { ...edit, warningThreshold: val },
                                      }));
                                    }}
                                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg font-mono font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  />
                                  <span className="font-mono text-xs text-slate-500 font-bold shrink-0">{edit.unit}</span>
                                </div>
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-rose-700 mb-1">
                                  {vi ? 'Ngưỡng nguy hiểm (Critical)' : 'Critical Threshold'}
                                </label>
                                <div className="flex items-center space-x-2">
                                  <input
                                    type="number"
                                    value={edit.criticalThreshold}
                                    disabled={!isOwner}
                                    onChange={e => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setThresholdEdits(prev => ({
                                        ...prev,
                                        [m]: { ...edit, criticalThreshold: val },
                                      }));
                                    }}
                                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg font-mono font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  />
                                  <span className="font-mono text-xs text-slate-500 font-bold shrink-0">{edit.unit}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* --------------------------------------------------------- */}
            {/* 5. MEMBERS & INVITATIONS (REAL)                           */}
            {/* --------------------------------------------------------- */}
            {activeCategory === 'members' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6">
                  {/* Invite Form (Owner Only) */}
                  {isOwner && (
                    <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                      <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                        {vi ? 'Mời Thành Viên Mới' : 'Invite New Member'}
                      </h3>
                      <div className="flex flex-wrap sm:flex-nowrap gap-2">
                        <input
                          type="email"
                          value={inviteEmail}
                          onChange={e => setInviteEmail(e.target.value)}
                          placeholder={vi ? 'Nhập email người cần mời...' : 'Enter member email...'}
                          className="flex-1 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={handleInviteMember}
                          disabled={isInviting || !inviteEmail.trim()}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition flex items-center space-x-1.5 shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {isInviting ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                          <span>{vi ? 'Gửi Lời Mời' : 'Send Invite'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Active Members List */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      {vi ? `Thành Viên Hiện Tại (${members.length})` : `Active Members (${members.length})`}
                    </h3>
                    <div className="space-y-2">
                      {members.map(mem => (
                        <div
                          key={mem.houseMemberId}
                          className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between"
                        >
                          <div className="flex items-center space-x-3 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-extrabold text-xs">
                              {mem.displayName ? mem.displayName.charAt(0).toUpperCase() : 'U'}
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold text-slate-900 truncate">{mem.displayName}</h4>
                              <p className="text-[10px] text-slate-500 font-mono">
                                {vi ? 'Gia nhập:' : 'Joined:'} {mem.joinedAt ? new Date(mem.joinedAt).toLocaleDateString('vi-VN') : '—'}
                              </p>
                            </div>
                          </div>

                          <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold ${
                            mem.role === 'OWNER' ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-700'
                          }`}>
                            {mem.role === 'OWNER' ? (vi ? 'Chủ nhà' : 'Owner') : (vi ? 'Thành viên' : 'Member')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Pending Invitations */}
                  {invitations.length > 0 && (
                    <div className="space-y-3 pt-3 border-t border-slate-100">
                      <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider text-amber-700">
                        {vi ? `Lời Mời Đang Chờ (${invitations.length})` : `Pending Invitations (${invitations.length})`}
                      </h3>
                      <div className="space-y-2">
                        {invitations.map(inv => (
                          <div
                            key={inv.invitationId}
                            className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/70 flex items-center justify-between"
                          >
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-slate-800 block truncate">{inv.invitedEmail}</span>
                              <span className="text-[10px] text-slate-400 block font-mono">
                                {vi ? 'Hết hạn:' : 'Expires:'} {new Date(inv.expiresAt).toLocaleDateString('vi-VN')}
                              </span>
                            </div>

                            {isOwner && (
                              <button
                                type="button"
                                onClick={() => handleRevokeInvite(inv.invitationId)}
                                className="px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold transition cursor-pointer"
                              >
                                {vi ? 'Thu hồi' : 'Revoke'}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* --------------------------------------------------------- */}
            {/* 6. DISPLAY LANGUAGE (I18N)                                */}
            {/* --------------------------------------------------------- */}
            {activeCategory === 'language' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      {vi ? 'Chọn Ngôn Ngữ Hệ Thống' : 'Select System Language'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {vi
                        ? 'Ngôn ngữ được lưu và áp dụng ngay lập tức cho toàn bộ giao diện điều khiển HSMIBot OS'
                        : 'Language preferences are applied immediately across the entire dashboard'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Option 1: Tiếng Việt */}
                    <div
                      onClick={() => handleSelectLanguage('vi')}
                      className={`p-5 rounded-2xl border-2 transition cursor-pointer flex items-center justify-between shadow-2xs ${
                        (lang || currentLang) === 'vi'
                          ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center space-x-4 min-w-0">
                        <span className="text-3xl shrink-0 select-none">🇻🇳</span>
                        <div className="min-w-0">
                          <div className="flex items-center space-x-2">
                            <h4 className="text-sm font-extrabold text-slate-900">Tiếng Việt</h4>
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-blue-100 text-blue-700 font-mono">
                              VI
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {vi ? 'Giao diện hiển thị toàn bộ bằng Tiếng Việt (mặc định)' : 'Vietnamese interface (default)'}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 pl-3">
                        {(lang || currentLang) === 'vi' ? (
                          <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold shadow-xs">
                            <Check className="w-4 h-4" />
                          </div>
                        ) : (
                          <div className="w-6 h-6 rounded-full border-2 border-slate-300" />
                        )}
                      </div>
                    </div>

                    {/* Option 2: English */}
                    <div
                      onClick={() => handleSelectLanguage('en')}
                      className={`p-5 rounded-2xl border-2 transition cursor-pointer flex items-center justify-between shadow-2xs ${
                        (lang || currentLang) === 'en'
                          ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center space-x-4 min-w-0">
                        <span className="text-3xl shrink-0 select-none">🇺🇸</span>
                        <div className="min-w-0">
                          <div className="flex items-center space-x-2">
                            <h4 className="text-sm font-extrabold text-slate-900">English</h4>
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-blue-100 text-blue-700 font-mono">
                              EN
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {vi ? 'Giao diện hệ thống hiển thị bằng Tiếng Anh' : 'System interface displayed in English'}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 pl-3">
                        {(lang || currentLang) === 'en' ? (
                          <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold shadow-xs">
                            <Check className="w-4 h-4" />
                          </div>
                        ) : (
                          <div className="w-6 h-6 rounded-full border-2 border-slate-300" />
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-500 flex items-start space-x-2.5">
                    <span className="text-base shrink-0">💡</span>
                    <p className="leading-relaxed">
                      {vi
                        ? 'Cài đặt ngôn ngữ được ghi nhớ vào bộ nhớ trình duyệt (localStorage: hsmibot_lang) và áp dụng đồng bộ ngay lập tức cho thanh điều hướng, bản đồ SLAM, các thẻ sự kiện và thông báo.'
                        : 'Language preference is stored in local storage and applied across sidebar, SLAM maps, events and notifications.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* --------------------------------------------------------- */}
            {/* 7. ACCOUNT & SECURITY SHORTCUTS                           */}
            {/* --------------------------------------------------------- */}
            {activeCategory === 'account' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs space-y-6">

                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-xs font-extrabold text-slate-900">
                          {vi ? 'Hồ sơ người dùng cá nhân' : 'User Profile Details'}
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {vi ? 'Cập nhật họ tên, số điện thoại, avatar và đổi mật khẩu' : 'Update name, phone, avatar and password'}
                        </p>
                      </div>

                      {onOpenProfile && (
                        <button
                          type="button"
                          onClick={onOpenProfile}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition flex items-center space-x-1.5 shadow-xs cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{vi ? 'Mở Hồ Sơ Cá Nhân' : 'Open Profile'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2 text-xs text-slate-600">
                    <h4 className="font-extrabold text-slate-800">{vi ? 'Thông tin phiên làm việc' : 'Session & System Info'}</h4>
                    <p className="text-[11px] leading-relaxed">
                      {vi
                        ? 'Hệ thống tuân thủ xác thực phân quyền nghiêm ngặt theo mô hình House. Mọi thao tác đều được bảo vệ qua JWT và phiên làm việc an toàn.'
                        : 'Authenticated via scoped House tokens with zero client-side mock persistence.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

          </main>

        </div>
      )}
    </div>
  </div>
);
};

export { SettingsView as SettingsPage };
