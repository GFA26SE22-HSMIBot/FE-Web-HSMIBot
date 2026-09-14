import React, { useState } from 'react';
import { 
  Bell, 
  ShieldAlert, 
  Flame, 
  AlertTriangle, 
  CheckCircle2, 
  Filter, 
  Clock, 
  MapPin, 
  Video, 
  ChevronRight, 
  Sparkles,
  Bot
} from 'lucide-react';
import { MobileLanguage, MobileUserProfile } from '../types';
import { mobileTranslations } from '../i18n/translations';

interface IncidentsScreenProps {
  user: MobileUserProfile;
  lang: MobileLanguage;
  onSelectIncident?: (incident: IncidentRecord) => void;
}

interface IncidentRecord {
  id: string;
  type: 'security' | 'fire' | 'system' | 'patrol';
  titleVI: string;
  titleEN: string;
  timeVI: string;
  timeEN: string;
  zoneVI: string;
  zoneEN: string;
  level: 'critical' | 'warning' | 'info';
  thumbnail: string;
}

const INITIAL_INCIDENTS: IncidentRecord[] = [
  {
    id: 'inc_1',
    type: 'security',
    titleVI: 'Phát hiện chuyển động lạ',
    titleEN: 'Unusual Motion Detected',
    timeVI: '10 phút trước • 18:48',
    timeEN: '10m ago • 18:48',
    zoneVI: 'Cửa Ban Công (Khu B)',
    zoneEN: 'Balcony Door (Zone B)',
    level: 'warning',
    thumbnail: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'inc_2',
    type: 'fire',
    titleVI: 'Nhiệt độ phòng tăng nhanh (31.2°C)',
    titleEN: 'Rapid Room Temp Rise (31.2°C)',
    timeVI: '2 giờ trước • 16:50',
    timeEN: '2h ago • 16:50',
    zoneVI: 'Khu Vực Bếp Nấu',
    zoneEN: 'Kitchen Area',
    level: 'warning',
    thumbnail: 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'inc_3',
    type: 'patrol',
    titleVI: 'Hoàn thành chu kỳ tuần tra an ninh',
    titleEN: 'Security Patrol Completed',
    timeVI: '4 giờ trước • 14:30',
    timeEN: '4h ago • 14:30',
    zoneVI: 'Toàn bộ Tầng 1 (84m²)',
    zoneEN: 'All Floor 1 (84m²)',
    level: 'info',
    thumbnail: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=300&auto=format&fit=crop&q=80'
  }
];

export const IncidentsScreen: React.FC<IncidentsScreenProps> = ({
  user,
  lang,
  onSelectIncident
}) => {
  const t = mobileTranslations[lang];
  const [filterType, setFilterType] = useState<string>('all');

  const filtered = filterType === 'all' 
    ? INITIAL_INCIDENTS 
    : INITIAL_INCIDENTS.filter((item) => item.type === filterType);

  return (
    <div className="min-h-full p-4 space-y-4 pb-8 select-none bg-slate-50 text-slate-900">
      
      {/* 1. Filter Pills */}
      <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'all', labelVI: 'Tất Cả', labelEN: 'All' },
          { id: 'security', labelVI: 'An Ninh', labelEN: 'Security' },
          { id: 'fire', labelVI: 'Khói & Lửa', labelEN: 'Fire & Smoke' },
          { id: 'patrol', labelVI: 'Tuần Tra', labelEN: 'Patrol' }
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilterType(f.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              filterType === f.id
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {lang === 'vi' ? f.labelVI : f.labelEN}
          </button>
        ))}
      </div>

      {/* 3. Incidents Feed */}
      <div className="space-y-3">
        {filtered.map((item) => (
          <div
            key={item.id}
            onClick={() => onSelectIncident && onSelectIncident(item)}
            className="p-3.5 bg-white rounded-3xl border border-slate-200 shadow-2xs hover:border-blue-300 hover:shadow-xs transition space-y-2.5 cursor-pointer active:scale-[0.99]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start space-x-3">
                <div className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 ${
                  item.level === 'critical' || item.level === 'warning'
                    ? 'bg-amber-50 text-amber-600 border border-amber-200'
                    : 'bg-blue-50 text-blue-600 border border-blue-200'
                }`}>
                  {item.type === 'security' && <ShieldAlert className="w-5 h-5" />}
                  {item.type === 'fire' && <Flame className="w-5 h-5" />}
                  {item.type === 'patrol' && <Bot className="w-5 h-5" />}
                </div>

                <div>
                  <h3 className="text-xs font-black text-slate-900 leading-snug">
                    {lang === 'vi' ? item.titleVI : item.titleEN}
                  </h3>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500 font-medium mt-0.5">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{lang === 'vi' ? item.timeVI : item.timeEN}</span>
                    </span>
                  </div>
                </div>
              </div>

              <span className={`px-2 py-0.5 rounded-md text-[9px] font-mono font-black uppercase ${
                item.level === 'warning'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}>
                {item.level}
              </span>
            </div>

            {/* Thumbnail and location */}
            <div className="flex items-center justify-between pt-1 border-t border-slate-100">
              <div className="flex items-center space-x-1.5 text-[10px] text-slate-600 font-mono">
                <MapPin className="w-3.5 h-3.5 text-blue-600" />
                <span>{lang === 'vi' ? item.zoneVI : item.zoneEN}</span>
              </div>

              <button
                type="button"
                className="text-[10px] font-bold text-blue-600 flex items-center gap-0.5 cursor-pointer hover:text-blue-800"
              >
                <span>{lang === 'vi' ? 'Xem lại clip' : 'Playback'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

    </div>
  );
};
