import React, { useState } from 'react';
import { 
  Mail, 
  Lock, 
  Eye, 
  EyeOff, 
  ArrowRight, 
  AlertCircle,
  Sparkles,
  Bot,
  UserPlus,
  ShieldCheck,
  CheckCircle2,
  Share2,
  Figma,
  ExternalLink,
  X,
  Maximize2
} from 'lucide-react';
import { MobileLanguage, MobileUserProfile, MobileUserRole } from '../types';
import { mobileTranslations } from '../i18n/translations';

interface MobileAuthScreenProps {
  lang: MobileLanguage;
  onLoginSuccess: (user: MobileUserProfile) => void;
  onOpenRegister: () => void;
}

export const MobileAuthScreen: React.FC<MobileAuthScreenProps> = ({
  lang,
  onLoginSuccess,
  onOpenRegister
}) => {
  const t = mobileTranslations[lang];

  const [email, setEmail] = useState('homeowner.khang@hsmibot.io');
  const [password, setPassword] = useState('HomeOwnerSecure99!');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showFigmaViewer, setShowFigmaViewer] = useState(false);

  const handleQuickFill = (role: MobileUserRole) => {
    setErrorMessage(null);
    if (role === 'admin') {
      setEmail('homeowner.khang@hsmibot.io');
      setPassword('HomeOwnerSecure99!');
    } else {
      setEmail('member.chau@hsmibot.io');
      setPassword('FamilyMemberPass2026!');
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMessage(
        lang === 'vi' ? 'Vui lòng nhập đầy đủ thông tin đăng nhập.' : 'Please enter your login credentials.'
      );
      return;
    }

    setIsLoading(true);

    setTimeout(() => {
      setIsLoading(false);
      const isMember = cleanEmail.includes('member') || cleanEmail.includes('chau') || cleanEmail.includes('kid');

      if (isMember) {
        onLoginSuccess({
          id: 'usr_mob_member_1',
          name: 'Bảo Châu (Thành Viên)',
          email: cleanEmail,
          role: 'member',
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
          phone: '+84 912 345 678',
          robotId: 'HSMI-BOT-9042-X',
          robotName: 'HSMIBot Alpha Sentry',
          memberSince: '12/2025',
          twoFactorEnabled: true,
          relationship: 'Vợ (Spouse)',
          accessLevel: 'standard',
          lastActive: 'Vừa xong'
        });
      } else {
        onLoginSuccess({
          id: 'usr_mob_admin',
          name: 'Luan H. Bao Khang',
          email: cleanEmail,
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
        });
      }
    }, 600);
  };

  return (
    <main className="relative w-full min-h-screen bg-[#faf8ff] text-[#131b2e] flex flex-col justify-between select-none">
      <div className="flex flex-col w-full h-full p-6 space-y-7 justify-center items-center pb-8">
        
        {/* Top Robot Branding & Header Section */}
        <div className="flex flex-col items-center w-full pt-4">
          
          {/* Main Mobile App Robot Logo Badge */}
          <div className="relative mb-4 group">
            <div className="w-[88px] h-[88px] rounded-[24px] bg-[#0046d3] flex items-center justify-center shadow-lg shadow-[#0046d3]/25 transition-transform duration-300 group-hover:scale-105">
              <Bot className="w-12 h-12 text-white" />
            </div>
            {/* Live Pulsing Glowing Status Pill */}
            <div className="absolute -top-1 -right-1 w-4 h-4 bg-[#58feb3] rounded-full shadow-[0_0_12px_rgba(88,254,179,0.8)] ring-2 ring-white animate-pulse" />
          </div>

          {/* ROS2 Badge */}
          <div className="flex items-center space-x-2 bg-[#0046d3]/10 rounded-full px-3.5 py-1 mb-3 border border-[#0046d3]/15">
            <Sparkles className="w-3.5 h-3.5 text-[#0046d3]" />
            <span className="font-mono text-xs font-semibold text-[#0046d3] uppercase tracking-wider">
              ROS2 AI Butler • Mobile v1.2
            </span>
          </div>

          {/* App Name & Welcome Headings */}
          <h1 className="text-2xl font-black text-[#131b2e] tracking-tight">
            HSMIBot Mobile
          </h1>
          <p className="text-lg font-bold text-[#131b2e] mt-2">
            {lang === 'vi' ? 'Chào mừng trở lại!' : 'Welcome Back!'}
          </p>
          <p className="text-xs text-[#737688] font-medium text-center mt-1">
            {lang === 'vi' 
              ? 'Đăng nhập vào HSMIBot Smart Butler & Security' 
              : 'Sign in to HSMIBot Smart Butler & Security'}
          </p>
        </div>

        {/* Error Alert if any */}
        {errorMessage && (
          <div className="w-full p-3.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-center gap-2.5 shadow-xs animate-in fade-in">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleLogin} className="w-full flex flex-col space-y-4">
          
          {/* Email Input Field */}
          <div className="flex flex-col space-y-1">
            <label className="text-[11px] font-bold text-[#434656] uppercase tracking-wider ml-1">
              {lang === 'vi' ? 'Địa chỉ Email (Email Address)' : 'Email Address'}
            </label>
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-[#737688] group-focus-within:text-[#0046d3] transition-colors">
                <Mail className="w-5 h-5" />
              </div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={lang === 'vi' ? 'Nhập địa chỉ email' : 'Enter your email'}
                className="w-full h-[56px] bg-white text-[#131b2e] text-sm font-medium rounded-xl pl-12 pr-4 shadow-[0_2px_12px_rgba(19,27,46,0.04)] border border-slate-200/80 focus:outline-none focus:ring-2 focus:ring-[#0046d3]/25 focus:border-[#0046d3] transition-all placeholder:text-[#737688]/60"
              />
            </div>
          </div>

          {/* Password Input Field */}
          <div className="flex flex-col space-y-1">
            <label className="text-[11px] font-bold text-[#434656] uppercase tracking-wider ml-1">
              {lang === 'vi' ? 'Mật khẩu hiện tại (Current Password)' : 'Current Password'}
            </label>
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-[#737688] group-focus-within:text-[#0046d3] transition-colors">
                <Lock className="w-5 h-5" />
              </div>
              <input
                id="passwordInput"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={lang === 'vi' ? 'Mật khẩu của bạn' : 'Password'}
                className={`w-full h-[56px] bg-white text-[#131b2e] text-sm font-medium rounded-xl pl-12 pr-12 shadow-[0_2px_12px_rgba(19,27,46,0.04)] border border-slate-200/80 focus:outline-none focus:ring-2 focus:ring-[#0046d3]/25 focus:border-[#0046d3] transition-all placeholder:text-[#737688]/60 ${
                  !showPassword ? 'tracking-[0.15em]' : ''
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 flex items-center pr-4 text-[#737688] hover:text-[#131b2e] transition-colors cursor-pointer"
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <EyeOff className="w-5 h-5" />
                ) : (
                  <Eye className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>

          {/* Submit Sign In Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-[52px] bg-gradient-to-r from-[#0046d3] to-[#2a68ff] hover:from-[#003ab3] hover:to-[#0046d3] text-white font-bold text-sm rounded-xl flex items-center justify-center space-x-2 transition-all shadow-lg shadow-[#0046d3]/25 active:scale-[0.98] cursor-pointer disabled:opacity-70 mt-1"
          >
            {isLoading ? (
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <span>{lang === 'vi' ? 'Đăng nhập ngay' : 'Sign in now'}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </>
            )}
          </button>

          {/* Register Card Link */}
          <div className="w-full bg-white rounded-xl h-[52px] flex items-center justify-between px-4 shadow-[0_2px_12px_rgba(19,27,46,0.03)] border border-slate-200/70">
            <span className="text-xs text-[#737688] font-medium">
              {lang === 'vi' ? 'Bạn chưa có tài khoản?' : "Don't have an account?"}
            </span>
            <button
              type="button"
              onClick={onOpenRegister}
              className="text-xs font-bold text-[#0046d3] flex items-center hover:text-[#003ab3] transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4 mr-1 text-[#0046d3]" />
              <span>{lang === 'vi' ? 'Đăng ký tài khoản mới' : 'Register new account'}</span>
            </button>
          </div>

        </form>

        {/* Quick Demo Logins Section */}
        <div className="w-full flex flex-col space-y-3 pt-3 border-t border-[#c3c5d9]/40">
          <p className="text-[11px] font-bold text-[#737688] uppercase tracking-widest text-center">
            {lang === 'vi' ? 'Tài Khoản Demo Trải Nghiệm' : 'Quick Demo Logins'}
          </p>
          <div className="flex space-x-3 w-full">
            <button
              type="button"
              onClick={() => handleQuickFill('admin')}
              className="flex-1 h-12 rounded-xl bg-[#eaedff] text-[#131b2e] text-xs font-bold flex items-center justify-center border border-transparent hover:border-[#0046d3]/30 hover:bg-[#dae2fd] transition-all cursor-pointer shadow-xs active:scale-95"
            >
              <span className="mr-1.5 text-base">👑</span>
              <span>{lang === 'vi' ? 'Gia Chủ (Admin)' : 'Homeowner (Admin)'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickFill('member')}
              className="flex-1 h-12 rounded-xl bg-[#f8f5ff] text-[#6b21a8] text-xs font-bold flex items-center justify-center border border-purple-200/60 hover:border-[#6b21a8]/30 hover:bg-purple-100/50 transition-all cursor-pointer shadow-xs active:scale-95"
            >
              <span className="mr-1.5 text-base">👥</span>
              <span>{lang === 'vi' ? 'Thành Viên' : 'Family Member'}</span>
            </button>
          </div>

          {/* Figma Mobile Showcase Viewer Button */}
          <button
            type="button"
            onClick={() => setShowFigmaViewer(true)}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 hover:from-slate-850 hover:to-indigo-900 text-white text-xs font-bold flex items-center justify-between px-4 border border-indigo-500/30 shadow-md shadow-indigo-950/20 transition-all cursor-pointer active:scale-98 group"
          >
            <div className="flex items-center space-x-2.5">
              <div className="w-6 h-6 rounded-lg bg-pink-500/20 text-pink-400 border border-pink-500/30 flex items-center justify-center text-[10px]">
                <Figma className="w-3.5 h-3.5" />
              </div>
              <span className="font-semibold text-slate-100">
                {lang === 'vi' ? 'Xem Toàn Bộ Giao Diện Figma Mobile' : 'View Figma Mobile UI Kit (14 Screens)'}
              </span>
            </div>
            <div className="flex items-center space-x-1 text-[10px] text-pink-400 font-mono font-bold bg-pink-500/10 px-2 py-0.5 rounded-md border border-pink-500/20 group-hover:bg-pink-500/20 transition">
              <span>14 Screens</span>
              <Maximize2 className="w-3 h-3 ml-0.5" />
            </div>
          </button>
        </div>

        {/* Encrypted Security Footer Banner */}
        <div className="flex items-center space-x-2 mt-auto pt-2 opacity-80">
          <ShieldCheck className="w-4 h-4 text-[#006c46]" />
          <span className="font-mono text-[11px] text-[#434656]">
            {lang === 'vi' 
              ? 'Luồng Video & LiDAR được mã hóa đầu-cuối' 
              : 'End-to-End Encrypted LiDAR & Video Stream'}
          </span>
        </div>

      </div>

      {/* =========================================================================
           FIGMA MOBILE SHOWCASE MODAL (FULLSCREEN PREVIEW)
           ========================================================================= */}
      {showFigmaViewer && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex flex-col items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200">
          <div className="w-full h-full max-w-6xl bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
            
            {/* Modal Header */}
            <div className="h-14 bg-slate-900 border-b border-slate-800 px-5 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-xl bg-pink-500/20 text-pink-400 border border-pink-500/30 flex items-center justify-center">
                  <Figma className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">HSMIBot Mobile • Figma UI Design System</span>
                    <span className="px-2 py-0.2 rounded-full text-[9px] font-mono font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">14 Mobile Screens</span>
                  </div>
                  <p className="text-[10px] text-slate-400">Xem trực tiếp bản vẽ chi tiết mọi màn hình (Login, Home, Map 2D SLAM, Camera PTZ, Cài đặt...)</p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <a
                  href="/figma/mobile_index.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold border border-slate-700 flex items-center gap-1.5 transition"
                >
                  <span>Từng Màn Hình Riêng</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <a
                  href="/figma/mobile_screens.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <span>Xem Tất Cả</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <button
                  type="button"
                  onClick={() => setShowFigmaViewer(false)}
                  className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center border border-slate-700 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body: Interactive iframe */}
            <div className="flex-1 w-full h-full bg-slate-950 relative">
              <iframe
                src="/figma/mobile_screens.html"
                title="HSMIBot Figma Mobile Design Showcase"
                className="w-full h-full border-0"
              />
            </div>

          </div>
        </div>
      )}
    </main>
  );
};
