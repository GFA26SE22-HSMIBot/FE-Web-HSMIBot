import React, { useState } from 'react';
import { 
  Mail, 
  Lock, 
  User, 
  Phone, 
  Eye, 
  EyeOff, 
  ArrowLeft, 
  ShieldCheck, 
  CheckCircle2, 
  AlertCircle,
  Cpu,
  Sparkles,
  Bot,
  Crown,
  FileText,
  X
} from 'lucide-react';
import { MobileLanguage, MobileUserProfile } from '../types';
import { mobileTranslations } from '../i18n/translations';

interface MobileRegisterScreenProps {
  lang: MobileLanguage;
  onRegisterSuccess: (user: MobileUserProfile) => void;
  onBackToLogin: () => void;
}

export const MobileRegisterScreen: React.FC<MobileRegisterScreenProps> = ({
  lang,
  onRegisterSuccess,
  onBackToLogin
}) => {
  const t = mobileTranslations[lang];

  // Form fields (Homeowner Only)
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [robotCode, setRobotCode] = useState('HSMI-BOT-9042-X');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);

  // States
  const [showPassword, setShowPassword] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!fullName.trim() || !email.trim() || !robotCode.trim() || !password) {
      setErrorMessage(t.fillAllFieldsError);
      return;
    }
    if (password.length < 8) {
      setErrorMessage(t.passwordTooShort);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage(t.passwordsDoNotMatch);
      return;
    }
    if (!agreeTerms) {
      setErrorMessage(
        lang === 'vi' 
          ? 'Vui lòng nhấn chọn đồng ý với Điều khoản dịch vụ & Chính sách bảo mật.' 
          : 'You must agree to the Terms of Service & Privacy Policy.'
      );
      return;
    }

    setIsLoading(true);

    setTimeout(() => {
      setIsLoading(false);
      setSuccessMessage(t.registrationSuccess);

      const newHomeowner: MobileUserProfile = {
        id: `usr_${Date.now()}`,
        name: fullName.trim(),
        email: email.trim().toLowerCase(),
        role: 'admin', // Homeowner primary admin
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
        phone: phone || '+84 908 889 999',
        robotId: robotCode.trim().toUpperCase(),
        robotName: `HSMIBot Alpha (${robotCode.trim().toUpperCase()})`,
        memberSince: '08/2026',
        twoFactorEnabled: true,
        relationship: 'Chủ Hộ (Primary Homeowner)',
        accessLevel: 'full',
        lastActive: 'Vừa xong'
      };

      setTimeout(() => {
        onRegisterSuccess(newHomeowner);
      }, 900);
    }, 800);
  };

  return (
    <div className="min-h-full w-full p-5 flex flex-col justify-between select-none bg-slate-50 text-slate-900 relative">
      
      <div className="pt-1 pb-6">
        
        {/* Top Back Navigation Bar */}
        <div className="flex items-center space-x-2.5 mb-4">
          <button
            type="button"
            onClick={onBackToLogin}
            className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-700 flex items-center justify-center hover:bg-slate-50 transition cursor-pointer shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-base font-black text-slate-900 tracking-tight">{t.registerTitle}</h1>
            <p className="text-[10px] text-slate-500 font-medium">
              {lang === 'vi' ? 'Đăng ký tài khoản Gia chủ quản trị Robot' : 'Register Homeowner Robot Administrator'}
            </p>
          </div>
        </div>

        {/* Homeowner Badge Note */}
        <div className="p-3 bg-blue-50/80 border border-blue-200/80 rounded-2xl flex items-center justify-between mb-3.5 shadow-2xs">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center text-xs shadow-xs shrink-0">
              <Crown className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <div className="text-xs font-black text-blue-900">
                {lang === 'vi' ? 'Quyền Hạn Gia Chủ (Homeowner)' : 'Homeowner Admin Privileges'}
              </div>
              <div className="text-[10px] text-blue-700 font-medium">
                {lang === 'vi' ? 'Toàn quyền kiểm soát và quản lý thành viên' : 'Full robot control & member management'}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[9px] font-mono font-bold">
            ADMIN
          </span>
        </div>

        {/* Success Alert */}
        {successMessage && (
          <div className="mb-3.5 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs flex items-center gap-2.5 shadow-2xs animate-in fade-in">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Error Alert */}
        {errorMessage && (
          <div className="mb-3.5 p-3 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-xs flex items-center gap-2.5 shadow-2xs animate-in fade-in">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Register Form */}
        <form onSubmit={handleRegister} className="space-y-3">
          
          {/* Full Name */}
          <div>
            <label className="block text-[10px] font-black uppercase text-slate-600 mb-1 tracking-wider">
              {t.fullName} <span className="text-red-500">*</span>
            </label>
            <div className="relative flex items-center">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Luan H. Bao Khang"
                required
                className="w-full pl-10 pr-3.5 py-2.5 bg-white rounded-2xl border border-slate-200 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 transition shadow-2xs"
              />
            </div>
          </div>

          {/* Email */}
          <div>
            <label className="block text-[10px] font-black uppercase text-slate-600 mb-1 tracking-wider">
              {t.emailLabel} <span className="text-red-500">*</span>
            </label>
            <div className="relative flex items-center">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="homeowner@hsmibot.io"
                required
                className="w-full pl-10 pr-3.5 py-2.5 bg-white rounded-2xl border border-slate-200 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 transition shadow-2xs"
              />
            </div>
          </div>

          {/* Phone */}
          <div>
            <label className="block text-[10px] font-black uppercase text-slate-600 mb-1 tracking-wider">
              {t.phoneLabel}
            </label>
            <div className="relative flex items-center">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+84 908 889 999"
                className="w-full pl-10 pr-3.5 py-2.5 bg-white rounded-2xl border border-slate-200 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 transition shadow-2xs"
              />
            </div>
          </div>

          {/* Robot Serial Code (Mã Robot) */}
          <div>
            <label className="block text-[10px] font-black uppercase text-slate-600 mb-1 tracking-wider flex items-center justify-between">
              <span>{lang === 'vi' ? 'Mã Thiết Bị Robot (Robot Serial)' : 'Robot Hardware ID'} <span className="text-red-500">*</span></span>
              <span className="text-[9px] text-purple-600 font-mono font-bold">ROS2 Sentry</span>
            </label>
            <div className="relative flex items-center">
              <Cpu className="w-4 h-4 text-purple-500 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                value={robotCode}
                onChange={(e) => setRobotCode(e.target.value)}
                placeholder="HSMI-BOT-9042-X"
                required
                className="w-full pl-10 pr-3.5 py-2.5 bg-purple-50/50 rounded-2xl border border-purple-200 text-xs font-mono font-bold text-purple-900 placeholder:text-purple-300 focus:outline-hidden focus:border-purple-600 focus:ring-2 focus:ring-purple-500/20 transition shadow-2xs uppercase"
              />
            </div>
            <p className="text-[9px] text-slate-400 mt-1 pl-1">
              {lang === 'vi' ? '💡 Mã in dưới đáy Robot hoặc trên thẻ kích hoạt đi kèm.' : '💡 Serial printed beneath the robot base.'}
            </p>
          </div>

          {/* Password */}
          <div>
            <label className="block text-[10px] font-black uppercase text-slate-600 mb-1 tracking-wider">
              {t.newPassword} <span className="text-red-500">*</span>
            </label>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                required
                className="w-full pl-10 pr-10 py-2.5 bg-white rounded-2xl border border-slate-200 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 transition shadow-2xs"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div>
            <label className="block text-[10px] font-black uppercase text-slate-600 mb-1 tracking-wider">
              {t.confirmNewPassword} <span className="text-red-500">*</span>
            </label>
            <div className="relative flex items-center">
              <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••••••"
                required
                className="w-full pl-10 pr-3.5 py-2.5 bg-white rounded-2xl border border-slate-200 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 transition shadow-2xs"
              />
            </div>
          </div>

          {/* Agree Terms Checkbox with Clickable Underlined Terms Link */}
          <div className="pt-1.5 flex items-start space-x-2.5">
            <input
              type="checkbox"
              id="terms-checkbox"
              checked={agreeTerms}
              onChange={(e) => setAgreeTerms(e.target.checked)}
              className="w-4 h-4 rounded mt-0.5 text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
            />
            <label htmlFor="terms-checkbox" className="text-xs text-slate-600 leading-snug cursor-pointer select-none">
              {lang === 'vi' ? 'Tôi đồng ý với ' : 'I agree to the '}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setShowTermsModal(true);
                }}
                className="text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer inline"
              >
                {lang === 'vi' ? 'Điều khoản dịch vụ & Chính sách bảo mật' : 'Terms of Service & Privacy Policy'}
              </button>
              {lang === 'vi' ? ' của hệ thống Robot HSMIBot.' : ' of the HSMIBot ecosystem.'}
            </label>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className={`w-full py-3 px-4 rounded-2xl text-xs font-black shadow-md flex items-center justify-center space-x-2 transition cursor-pointer active:scale-98 mt-3 ${
              agreeTerms 
                ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/25' 
                : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
            }`}
          >
            {isLoading ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <span>{t.registerBtn}</span>
            )}
          </button>
        </form>

        {/* Login Link Card */}
        <div className="mt-4 text-center text-xs text-slate-500">
          <span>{t.alreadyHaveAccountPrompt} </span>
          <button
            type="button"
            onClick={onBackToLogin}
            className="text-blue-600 hover:text-blue-700 font-bold underline cursor-pointer ml-1"
          >
            {t.loginNowLink}
          </button>
        </div>

      </div>

      {/* =========================================================================
           TERMS OF SERVICE & PRIVACY POLICY MODAL (Model thông tin dịch vụ)
           ========================================================================= */}
      {showTermsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 space-y-3.5 max-h-[85vh] flex flex-col">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-2 shrink-0">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-slate-900">
                    {lang === 'vi' ? 'Điều Khoản Dịch Vụ HSMIBot' : 'HSMIBot Terms of Service'}
                  </h3>
                  <p className="text-[9px] text-slate-400">Phiên bản bảo mật v1.2</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto no-scrollbar space-y-3 text-[11px] text-slate-600 leading-relaxed pr-1">
              <section className="space-y-1">
                <h4 className="font-black text-slate-900 text-xs">1. Giới thiệu dự án HSMIBot</h4>
                <p>
                  HSMIBot (Home Security & Mobile Intelligence Robot) là hệ thống robot quản gia thông minh phục vụ an ninh hộ gia đình, tự động tuần tra 2D SLAM Nav2, phát hiện khói nhiệt và truyền luồng video thời gian thực mã hóa 2 chiều.
                </p>
              </section>

              <section className="space-y-1">
                <h4 className="font-black text-slate-900 text-xs">2. Quyền hạn và trách nhiệm của Gia chủ</h4>
                <p>
                  Gia chủ (Homeowner) nắm giữ quyền quản trị cao nhất trên Robot, bao gồm quyền gán mã thiết bị, cấp/thu hồi quyền truy cập của các thành viên gia đình và cấu hình chế độ tuần tra an ninh.
                </p>
              </section>

              <section className="space-y-1">
                <h4 className="font-black text-slate-900 text-xs">3. Bảo mật hình ảnh & Cảm biến LiDAR</h4>
                <p>
                  Mọi luồng dữ liệu hình ảnh 4K AI, cảm biến LiDAR và bản đồ SLAM của căn nhà được mã hóa đầu cuối (E2EE) và chỉ được lưu trữ cục bộ trên Robot hoặc truyền bảo mật qua giao thức WebRTC trực tiếp tới điện thoại của người dùng.
                </p>
              </section>

              <section className="space-y-1">
                <h4 className="font-black text-slate-900 text-xs">4. Cảnh báo an toàn khẩn cấp</h4>
                <p>
                  Khi phát hiện nồng độ khói/nhiệt độ vượt ngưỡng hoặc người lạ xâm nhập khu vực cấm, Robot sẽ tự động phát còi báo động 105dB và đẩy thông báo khẩn cấp tới ứng dụng di động của toàn bộ thành viên.
                </p>
              </section>
            </div>

            {/* Modal Footer Actions */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => {
                  setAgreeTerms(true);
                  setShowTermsModal(false);
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs cursor-pointer text-center"
              >
                {lang === 'vi' ? 'Tôi Đã Hiểu & Đồng Ý' : 'I Understand & Agree'}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
