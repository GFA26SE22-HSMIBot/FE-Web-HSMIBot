import React from 'react';
import { 
  Home, 
  Video, 
  MapPin, 
  ShieldAlert, 
  Settings 
} from 'lucide-react';
import { MobileTabId, MobileLanguage } from '../../types';
import { mobileTranslations } from '../../i18n/translations';

interface MobileBottomNavProps {
  activeTab: MobileTabId;
  onSelectTab: (tab: MobileTabId) => void;
  lang: MobileLanguage;
  unreadIncidentsCount?: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  lang,
  unreadIncidentsCount = 1
}) => {
  const t = mobileTranslations[lang];

  const tabs = [
    {
      id: 'home' as MobileTabId,
      label: t.home,
      icon: Home
    },
    {
      id: 'camera' as MobileTabId,
      label: t.camera,
      icon: Video
    },
    {
      id: 'map' as MobileTabId,
      label: t.map,
      icon: MapPin
    },
    {
      id: 'incidents' as MobileTabId,
      label: t.incidents,
      icon: ShieldAlert,
      badge: unreadIncidentsCount > 0 ? unreadIncidentsCount : null
    },
    {
      id: 'settings' as MobileTabId,
      label: t.settings,
      icon: Settings
    }
  ];

  return (
    <div className="bg-white border-t border-slate-200 shrink-0 select-none shadow-lg">
      <nav className="h-16 px-2 flex items-center justify-around">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = 
            activeTab === tab.id ||
            (tab.id === 'settings' && ['profile', 'change_password', 'language_select', 'members_list', 'member_detail', 'fire_matrix'].includes(activeTab)) ||
            (tab.id === 'incidents' && activeTab === 'incident_detail') ||
            (tab.id === 'map' && activeTab === 'map_edit');

          return (
            <button
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={`flex flex-col items-center justify-center w-14 py-1 transition cursor-pointer relative ${
                isActive ? 'text-blue-600 font-black scale-105' : 'text-slate-400 hover:text-slate-600 font-bold'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" />
                {tab.badge && (
                  <span className="absolute -top-1 -right-2 flex h-3.5 min-w-3.5 px-0.5 rounded-full bg-red-500 text-white font-mono text-[8px] font-black items-center justify-center ring-1.5 ring-white animate-pulse">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] mt-0.5 tracking-tight">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* iOS Home Indicator */}
      <div className="h-4 flex items-center justify-center bg-white">
        <div className="w-28 h-1 bg-slate-300 rounded-full"></div>
      </div>
    </div>
  );
};
