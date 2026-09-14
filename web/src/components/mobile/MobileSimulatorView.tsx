import { useAppTranslation } from '../../i18n';
import React, { useState } from 'react';
import { Monitor, ArrowRight } from 'lucide-react';
import { 
  MobileLanguage, 
  MobileUserProfile, 
  MobileTabId,
  MapZone,
  MapWall,
  Waypoint,
  RobotPosition,
  IncidentRecord
} from '../../../../mobile/src/types';
import { mobileTranslations } from '../../../../mobile/src/i18n/translations';
import { MobileHeader } from '../../../../mobile/src/components/navigation/MobileHeader';
import { MobileBottomNav } from '../../../../mobile/src/components/navigation/MobileBottomNav';
import { MobileHomeScreen } from '../../../../mobile/src/screens/HomeScreen';
import { CameraScreen } from '../../../../mobile/src/screens/CameraScreen';
import { MapScreen } from '../../../../mobile/src/screens/MapScreen';
import { MapEditScreen } from '../../../../mobile/src/screens/MapEditScreen';
import { IncidentsScreen } from '../../../../mobile/src/screens/IncidentsScreen';
import { IncidentDetailScreen } from '../../../../mobile/src/screens/IncidentDetailScreen';
import { SettingsScreen } from '../../../../mobile/src/screens/SettingsScreen';
import { FireMatrixScreen } from '../../../../mobile/src/screens/FireMatrixScreen';
import { ProfileScreen } from '../../../../mobile/src/screens/ProfileScreen';
import { ChangePasswordScreen } from '../../../../mobile/src/screens/ChangePasswordScreen';
import { LanguageScreen } from '../../../../mobile/src/screens/LanguageScreen';
import { MembersListScreen } from '../../../../mobile/src/screens/MembersListScreen';
import { MemberDetailScreen } from '../../../../mobile/src/screens/MemberDetailScreen';
import { PlaceholderScreen } from '../../../../mobile/src/screens/PlaceholderScreen';
import { MobileAuthScreen } from '../../../../mobile/src/screens/MobileAuthScreen';
import { MobileRegisterScreen } from '../../../../mobile/src/screens/MobileRegisterScreen';
import { 
  INITIAL_MAP_ZONES, 
  INITIAL_MAP_WALLS, 
  INITIAL_WAYPOINTS, 
  INITIAL_ROBOT_POSITION 
} from '../../../../mobile/src/data/mapDefaults';

interface MobileSimulatorViewProps {
  lang: MobileLanguage;
  onLanguageChange: (lang: MobileLanguage) => void;
  onExitMobileSimulator?: () => void;
}

// Initial Mock Household Members
const INITIAL_MEMBERS: MobileUserProfile[] = [
  {
    id: 'usr_mob_admin',
    name: 'Luan H. Bao Khang',
    email: 'homeowner.khang@hsmibot.io',
    role: 'admin',
    avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
    phone: '+84 908 889 999',
    robotId: 'HSMI-BOT-9042-X',
    robotName: 'HSMIBot Alpha Sentry',
    memberSince: '08/2025',
    twoFactorEnabled: true,
    relationship: 'Chủ Hộ (Primary Homeowner)',
    accessLevel: 'full',
    lastActive: 'Vừa xong'
  },
  {
    id: 'usr_mob_member_1',
    name: 'Bảo Châu (Vợ)',
    email: 'member.chau@hsmibot.io',
    role: 'member',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    phone: '+84 912 345 678',
    robotId: 'HSMI-BOT-9042-X',
    robotName: 'HSMIBot Alpha Sentry',
    memberSince: '12/2025',
    twoFactorEnabled: true,
    relationship: 'Vợ (Spouse)',
    accessLevel: 'full',
    lastActive: '5 phút trước'
  },
  {
    id: 'usr_mob_member_2',
    name: 'Bảo Long (Con Trai)',
    email: 'long.kid@hsmibot.io',
    role: 'member',
    avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=80',
    phone: '+84 903 111 222',
    robotId: 'HSMI-BOT-9042-X',
    robotName: 'HSMIBot Alpha Sentry',
    memberSince: '01/2026',
    twoFactorEnabled: false,
    relationship: 'Con trai (Son)',
    accessLevel: 'standard',
    lastActive: '2 giờ trước'
  },
  {
    id: 'usr_mob_member_3',
    name: 'Bà Mai (Mẹ)',
    email: 'grandma.mai@hsmibot.io',
    role: 'member',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
    phone: '+84 909 333 444',
    robotId: 'HSMI-BOT-9042-X',
    robotName: 'HSMIBot Alpha Sentry',
    memberSince: '02/2026',
    twoFactorEnabled: false,
    relationship: 'Bà / Mẹ (Grandmother)',
    accessLevel: 'standard',
    lastActive: '1 ngày trước'
  },
  {
    id: 'usr_mob_member_4',
    name: 'Minh Tuấn (Kỹ Thuật Viên)',
    email: 'technician.tuan@hsmibot.io',
    role: 'member',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    phone: '+84 988 555 777',
    robotId: 'HSMI-BOT-9042-X',
    robotName: 'HSMIBot Alpha Sentry',
    memberSince: '03/2026',
    twoFactorEnabled: true,
    relationship: 'Kỹ sư bảo trì (Service Tech)',
    accessLevel: 'standard',
    lastActive: '3 ngày trước'
  }
];

export const MobileSimulatorView: React.FC<MobileSimulatorViewProps> = ({
  lang,
  onLanguageChange,
  onExitMobileSimulator
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  // Mobile Session State
  const [currentUser, setCurrentUser] = useState<MobileUserProfile | null>(() => INITIAL_MEMBERS[0]);
  const [authView, setAuthView] = useState<'login' | 'register'>('login');
  const [membersList, setMembersList] = useState<MobileUserProfile[]>(INITIAL_MEMBERS);
  const [selectedMember, setSelectedMember] = useState<MobileUserProfile | null>(null);

  const [activeTab, setActiveTab] = useState<MobileTabId>('home');
  const [unreadCount, setUnreadCount] = useState(1);
  const [selectedIncident, setSelectedIncident] = useState<IncidentRecord | null>(null);

  // Shared Map State (Persisted across Map view and Map edit mode)
  const [mapZones, setMapZones] = useState<MapZone[]>(INITIAL_MAP_ZONES);
  const [mapWalls, setMapWalls] = useState<MapWall[]>(INITIAL_MAP_WALLS);
  const [mapWaypoints, setMapWaypoints] = useState<Waypoint[]>(INITIAL_WAYPOINTS);
  const [robotPos, setRobotPos] = useState<RobotPosition>(INITIAL_ROBOT_POSITION);
  const [mapEditBackTrigger, setMapEditBackTrigger] = useState<number>(0);

  const handleUpdateProfile = (updated: Partial<MobileUserProfile>) => {
    setCurrentUser((prev) => {
      if (!prev) return null;
      const updatedUser = { ...prev, ...updated };
      setMembersList((list) => list.map((m) => (m.id === prev.id ? updatedUser : m)));
      return updatedUser;
    });
  };

  const handleDeleteMember = (memberId: string) => {
    setMembersList((list) => list.filter((m) => m.id !== memberId));
    setActiveTab('members_list');
    setSelectedMember(null);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setAuthView('login');
    setActiveTab('home');
  };

  const renderScreen = () => {
    if (!currentUser) {
      if (authView === 'register') {
        return (
          <MobileRegisterScreen
            lang={lang}
            onRegisterSuccess={(newUser) => {
              setMembersList((prev) => [newUser, ...prev]);
              setCurrentUser(newUser);
              setActiveTab('home');
            }}
            onBackToLogin={() => setAuthView('login')}
          />
        );
      }

      return (
        <MobileAuthScreen
          lang={lang}
          onLoginSuccess={(user) => {
            setCurrentUser(user);
            setActiveTab('home');
          }}
          onOpenRegister={() => setAuthView('register')}
        />
      );
    }

    switch (activeTab) {
      case 'home':
        return (
          <MobileHomeScreen
            user={currentUser}
            lang={lang}
            onNavigate={(tab) => setActiveTab(tab)}
          />
        );
      case 'camera':
        return (
          <CameraScreen
            user={currentUser}
            lang={lang}
            onBack={() => setActiveTab('home')}
          />
        );
      case 'map':
        return (
          <MapScreen
            user={currentUser}
            lang={lang}
            zones={mapZones}
            walls={mapWalls}
            waypoints={mapWaypoints}
            robotPosition={robotPos}
            onNavigateToEdit={() => setActiveTab('map_edit')}
            onUpdateRobotPosition={(pos) => setRobotPos(pos)}
            onUpdateWaypoints={(wps) => setMapWaypoints(wps)}
            onSaveNewMapFromScan={(scannedZones, scannedWalls, scannedWaypoints) => {
              setMapZones(scannedZones);
              setMapWalls(scannedWalls);
              setMapWaypoints(scannedWaypoints);
            }}
          />
        );
      case 'map_edit':
        return (
          <MapEditScreen
            user={currentUser}
            lang={lang}
            initialZones={mapZones}
            initialWalls={mapWalls}
            initialWaypoints={mapWaypoints}
            robotPosition={robotPos}
            backRequestTrigger={mapEditBackTrigger}
            onSave={(updatedZones, updatedWalls, updatedWaypoints) => {
              setMapZones(updatedZones);
              setMapWalls(updatedWalls);
              setMapWaypoints(updatedWaypoints);
              setActiveTab('map');
            }}
            onCancel={() => setActiveTab('map')}
          />
        );
      case 'incidents':
        return (
          <IncidentsScreen
            user={currentUser}
            lang={lang}
            onSelectIncident={(incident) => {
              setSelectedIncident(incident);
              setActiveTab('incident_detail');
            }}
          />
        );
      case 'incident_detail':
        return selectedIncident ? (
          <IncidentDetailScreen
            user={currentUser}
            lang={lang}
            incident={selectedIncident}
            onBack={() => {
              setActiveTab('incidents');
              setSelectedIncident(null);
            }}
            onNavigateToCamera={() => setActiveTab('camera')}
          />
        ) : (
          <IncidentsScreen
            user={currentUser}
            lang={lang}
            onSelectIncident={(incident) => {
              setSelectedIncident(incident);
              setActiveTab('incident_detail');
            }}
          />
        );
      case 'settings':
        return (
          <SettingsScreen
            user={currentUser}
            lang={lang}
            onNavigate={(tab) => setActiveTab(tab)}
            onLogout={handleLogout}
            onSwitchToWeb={onExitMobileSimulator}
          />
        );
      case 'fire_matrix':
        return (
          <FireMatrixScreen
            user={currentUser}
            lang={lang}
            onBack={() => setActiveTab('settings')}
          />
        );
      case 'profile':
        return (
          <ProfileScreen
            user={currentUser}
            lang={lang}
            onUpdateUser={handleUpdateProfile}
            onNavigate={(tab) => setActiveTab(tab)}
            onBack={() => setActiveTab('settings')}
          />
        );
      case 'change_password':
        return (
          <ChangePasswordScreen
            lang={lang}
            onBack={() => setActiveTab('settings')}
          />
        );
      case 'language_select':
        return (
          <LanguageScreen
            lang={lang}
            onLanguageChange={onLanguageChange}
            onBack={() => setActiveTab('settings')}
          />
        );
      case 'members_list':
        return (
          <MembersListScreen
            members={membersList}
            currentUser={currentUser}
            lang={lang}
            onSelectMember={(member) => {
              setSelectedMember(member);
              setActiveTab('member_detail');
            }}
            onBack={() => setActiveTab('settings')}
          />
        );
      case 'member_detail':
        return selectedMember ? (
          <MemberDetailScreen
            member={selectedMember}
            currentUser={currentUser}
            lang={lang}
            onDeleteMember={handleDeleteMember}
            onBack={() => setActiveTab('members_list')}
          />
        ) : (
          <MembersListScreen
            members={membersList}
            currentUser={currentUser}
            lang={lang}
            onSelectMember={(member) => {
              setSelectedMember(member);
              setActiveTab('member_detail');
            }}
            onBack={() => setActiveTab('settings')}
          />
        );
      default:
        return (
          <PlaceholderScreen
            tab={activeTab}
            lang={lang}
          />
        );
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-100 flex flex-col justify-between overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif] text-slate-800 antialiased select-none">
      
      {/* 0. Simulator Control Bar (Switch back to Web Portal) */}
      {onExitMobileSimulator && (
        <aside aria-label="Simulator Switcher Bar" className="w-full bg-slate-900 text-white px-4 py-2 flex items-center justify-between text-xs border-b border-slate-800 shrink-0 z-50">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="font-bold text-[11px] text-slate-200">
              {t('common:mobileAppSimulatorModeIos')}
            </span>
          </div>

          <button
            type="button"
            onClick={onExitMobileSimulator}
            className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold text-xs transition flex items-center space-x-1.5 shadow-sm active:scale-95 cursor-pointer"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>{t('common:backToWebOs')}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </aside>
      )}

      {/* 1. Mobile Header with Dynamic Tab Headers & iOS Status Bar */}
      {currentUser && (
        <MobileHeader
          activeTab={activeTab}
          user={currentUser}
          lang={lang}
          unreadCount={unreadCount}
          onOpenProfile={() => setActiveTab('profile')}
          onOpenNotifications={() => {
            setActiveTab('incidents');
            setUnreadCount(0);
          }}
          onOpenSettings={() => setActiveTab('settings')}
          onBack={() => {
            if (activeTab === 'map_edit') {
              setMapEditBackTrigger((prev) => prev + 1);
            } else if (activeTab === 'member_detail') {
              setActiveTab('members_list');
            } else if (['profile', 'change_password', 'language_select', 'members_list'].includes(activeTab)) {
              setActiveTab('settings');
            } else {
              setActiveTab('home');
            }
          }}
        />
      )}

      {/* 2. Main Screen Viewport (Full Mobile Width & Height) */}
      <main className="flex-1 overflow-y-auto no-scrollbar bg-slate-50">
        {renderScreen()}
      </main>

      {/* 3. Bottom 5 Navigation Tabs (Hidden when in Map Editor Mode) */}
      {currentUser && activeTab !== 'map_edit' && (
        <MobileBottomNav
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            if (tab === 'incidents') setUnreadCount(0);
          }}
          lang={lang}
          unreadIncidentsCount={unreadCount}
        />
      )}

    </div>
  );
};
