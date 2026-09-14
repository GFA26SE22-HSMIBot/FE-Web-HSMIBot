import React from 'react';
import { 
  Video, 
  MapPin, 
  ShieldAlert, 
  Sliders 
} from 'lucide-react';
import { MobileLanguage, MobileTabId } from '../types';
import { mobileTranslations } from '../i18n/translations';

interface PlaceholderScreenProps {
  tab: MobileTabId;
  lang: MobileLanguage;
}

export const PlaceholderScreen: React.FC<PlaceholderScreenProps> = ({
  tab,
  lang
}) => {
  const t = mobileTranslations[lang];

  const getDetails = () => {
    switch (tab) {
      case 'camera':
        return {
          title: lang === 'vi' ? 'Màn Hình Camera Trực Tiếp' : 'Live Camera View',
          icon: Video,
          color: 'text-blue-600 bg-blue-50',
          desc: lang === 'vi'
            ? 'Phân hệ xem camera WebRTC 4K AI, điều khiển xoay PTZ 360 và đàm thoại âm thanh 2 chiều cho gia chủ và thành viên.'
            : 'WebRTC 4K AI live stream with 360 PTZ controls and 2-way audio communication.'
        };
      case 'map':
        return {
          title: lang === 'vi' ? 'Màn Hình Bản Đồ & Điều Hướng' : 'Map & Navigation',
          icon: MapPin,
          color: 'text-emerald-600 bg-emerald-50',
          desc: lang === 'vi'
            ? 'Bản đồ SLAM thu nhỏ theo thời gian thực, đánh dấu điểm Waypoints và điều khiển robot chỉ đường 1-chạm.'
            : 'Real-time 2D SLAM mini floorplan with waypoint markers and 1-touch navigation dispatch.'
        };
      case 'incidents':
        return {
          title: lang === 'vi' ? 'Nhật Ký An Ninh & Sự Cố' : 'Security & Incident Log',
          icon: ShieldAlert,
          color: 'text-red-600 bg-red-50',
          desc: lang === 'vi'
            ? 'Lịch sử sự cố an ninh, cảnh báo phát hiện người lạ, khói nhiệt kèm hình ảnh snapshot AI tức thời.'
            : 'Historical incident feed, stranger intruder detection, and thermal heat anomalies with AI snapshots.'
        };
      default:
        return {
          title: t.underDevTitle,
          icon: Sliders,
          color: 'text-purple-600 bg-purple-50',
          desc: t.underDevMsg
        };
    }
  };

  const info = getDetails();
  const Icon = info.icon;

  return (
    <div className="p-4 space-y-4 pb-6 select-none">
      <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center shadow-2xs space-y-3">
        <div className={`w-14 h-14 rounded-2xl ${info.color} flex items-center justify-center mx-auto shadow-xs`}>
          <Icon className="w-7 h-7" />
        </div>
        <h3 className="text-sm font-black text-slate-900">{info.title}</h3>
        <span className="inline-block px-3 py-1 bg-amber-100 text-amber-800 font-mono text-[10px] font-bold rounded-full">
          🚧 {t.underDevTitle.toUpperCase()}
        </span>
        <p className="text-xs text-slate-500 leading-relaxed font-medium">
          {info.desc}
        </p>
      </div>
    </div>
  );
};
