import React from 'react';
import { Bot, CloudOff, LogOut, RefreshCw, WifiOff } from 'lucide-react';
import type { Language } from '../../types';
import type { BackendOutageReason } from '../../services/backendConnectivity';

export interface ServerUnavailableOverlayProps {
  reason: BackendOutageReason | null;
  lang: Language;
  reconnecting: boolean;
  countdownSeconds: number;
  onRetry: () => void;
  onLogout: () => void;
  onLanguageChange: (lang: Language) => void;
}

/**
 * Full-screen overlay displayed when the backend service or network is unreachable.
 * Keeps underlying shell and active route mounted so recovery restores the user's exact page.
 */
export const ServerUnavailableOverlay: React.FC<ServerUnavailableOverlayProps> = ({
  reason,
  lang,
  reconnecting,
  countdownSeconds,
  onRetry,
  onLogout,
  onLanguageChange,
}) => {
  const isVI = lang === 'vi';
  const isOffline = reason === 'offline';

  const badgeText = isOffline
    ? isVI
      ? 'Mất kết nối mạng'
      : 'Offline'
    : isVI
      ? 'Tạm gián đoạn dịch vụ'
      : 'Service temporarily unavailable';

  const titleText = isOffline
    ? isVI
      ? 'Thiết bị đang mất kết nối Internet'
      : 'No internet connection'
    : isVI
      ? 'Máy chủ tạm thời không phản hồi'
      : 'Server temporarily unavailable';

  const descText = isOffline
    ? isVI
      ? 'Xin lỗi vì sự gián đoạn này. Thiết bị hiện đang mất kết nối Internet. Quý khách vui lòng kiểm tra lại Wi-Fi hoặc mạng di động — trang sẽ tự động tiếp tục ngay khi có mạng trở lại.'
      : 'We apologize for the interruption. Your device appears to be offline. Please check your Wi-Fi or network connection — your page will automatically resume once you are back online.'
    : isVI
      ? 'Thành thật xin lỗi quý khách vì sự bất tiện này. Hệ thống hiện đang bảo trì hoặc tạm thời gián đoạn kết nối. Quý khách vui lòng đợi trong giây lát — trang sẽ tự động mở lại ngay khi máy chủ sẵn sàng.'
      : 'We sincerely apologize for the inconvenience. Our service is temporarily undergoing maintenance or experiencing a brief connection interruption. Please wait a moment — your page will automatically resume once the service is ready.';

  const statusLine = reconnecting
    ? isVI
      ? 'Đang kiểm tra lại kết nối...'
      : 'Checking connection...'
    : isOffline
      ? isVI
        ? 'Tự động kết nối lại ngay khi có mạng...'
        : 'Will reconnect automatically once online...'
      : isVI
        ? `Đang tự động kiểm tra kết nối lại sau ${countdownSeconds} giây...`
        : `Automatically retrying in ${countdownSeconds}s...`;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="server-outage-title"
      className="fixed inset-0 z-[90] flex min-h-screen flex-col justify-between overflow-y-auto bg-[#F8FAFC] px-6 py-6 sm:px-9"
      style={{
        backgroundImage:
          'radial-gradient(900px 420px at 50% -80px, rgba(37, 99, 235, 0.08), transparent 65%), radial-gradient(600px 320px at 50% 45%, rgba(245, 158, 11, 0.06), transparent 70%)',
      }}
    >
      {/* Minimal Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-blue-700 text-white shadow-sm shadow-blue-600/25">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[15px] font-extrabold tracking-tight text-slate-900">HSMIBot OS</div>
            <div className="text-[11px] text-slate-500">
              {isVI ? 'Robot Quản Gia Thông Minh' : 'Smart Butler Robot'}
            </div>
          </div>
        </div>

        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => onLanguageChange('vi')}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
              isVI ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            VN VI
          </button>
          <button
            type="button"
            onClick={() => onLanguageChange('en')}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
              !isVI ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            US EN
          </button>
        </div>
      </header>

      {/* Centered Outage Card */}
      <div className="flex flex-1 items-center justify-center py-6">
        <section className="w-full max-w-[500px] rounded-[28px] border border-slate-200 bg-white px-7 py-10 text-center shadow-[0_24px_48px_-26px_rgba(15,23,42,0.18),0_4px_16px_-6px_rgba(15,23,42,0.05)] sm:px-10 sm:py-11">
          <div className="mx-auto mb-[18px] flex h-[68px] w-[68px] items-center justify-center rounded-[22px] border border-amber-200 bg-amber-50 text-amber-600">
            {isOffline ? <WifiOff className="h-8 w-8" /> : <CloudOff className="h-8 w-8" />}
          </div>

          <div className="mb-3.5 inline-flex items-center gap-1.5 rounded-full bg-amber-100/90 px-3 py-1 text-[11.5px] font-bold text-amber-900">
            {badgeText}
          </div>

          <h1
            id="server-outage-title"
            className="text-[22px] font-bold leading-snug tracking-tight text-slate-900"
          >
            {titleText}
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-slate-600">{descText}</p>

          <div className="mt-6 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-600">
            <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500 animate-pulse" />
            <span>{statusLine}</span>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onRetry}
              disabled={reconnecting}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 text-[13.5px] font-semibold text-white shadow-sm shadow-sky-600/30 transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-65 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${reconnecting ? 'animate-spin' : ''}`} />
              <span>
                {reconnecting
                  ? isVI
                    ? 'Đang thử lại...'
                    : 'Reconnecting...'
                  : isVI
                    ? 'Thử kết nối lại'
                    : 'Reconnect'}
              </span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[13.5px] font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>{isVI ? 'Đăng xuất' : 'Sign out'}</span>
            </button>
          </div>
        </section>
      </div>

      <div className="h-6" aria-hidden="true" />
    </div>
  );
};
