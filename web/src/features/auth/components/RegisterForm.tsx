import { useAppTranslation } from '../../../i18n';
import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  User, 
  Mail, 
  Phone,
  Lock, 
  Eye, 
  EyeOff, 
  CheckCircle2, 
  AlertCircle, 
  Cpu, 
  ArrowRight, 
  ArrowLeft, 
  Check,
  ShieldCheck,
  RotateCw,
  Clock,
  KeyRound,
  Send
} from 'lucide-react';
import { Language, UserProfile } from '../../../types';
import { TermsPrivacyModal } from './TermsPrivacyModal';
import { authApi, BackendAccount } from '../../../services/authApi';

interface RegisterFormProps {
  lang: Language;
  onLanguageChange: (lang: Language) => void;
  onLoginSuccess: (user: UserProfile) => void;
  onSwitchToLogin: () => void;
}

export const RegisterForm: React.FC<RegisterFormProps> = ({
  lang,
  onLanguageChange,
  onLoginSuccess,
  onSwitchToLogin
}) => {
  const { t } = useAppTranslation();

  // Form Fields matching Backend API { email, password, fullName, phone }
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);

  // UI States
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [registeredAccount, setRegisteredAccount] = useState<BackendAccount | null>(null);
  const [showTermsModal, setShowTermsModal] = useState(false);

  // OTP Verification States
  const [otpCode, setOtpCode] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpSuccess, setOtpSuccess] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  // Cooldown countdown effect (1 second tick)
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Live Email Validation
  const isEmailValid = useMemo(() => {
    if (!email) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  }, [email]);

  // Real-time Password Strength Calculation
  const passwordChecks = useMemo(() => {
    return {
      length: password.length >= 8,
      upper: /[A-Z]/.test(password),
      number: /[0-9]/.test(password),
      special: /[^A-Za-z0-9]/.test(password)
    };
  }, [password]);

  const strengthScore = useMemo(() => {
    if (!password) return 0;
    let score = 0;
    if (passwordChecks.length) score += 1;
    if (passwordChecks.upper) score += 1;
    if (passwordChecks.number) score += 1;
    if (passwordChecks.special) score += 1;
    return score;
  }, [password, passwordChecks]);

  const getStrengthLabel = () => {
    switch (strengthScore) {
      case 1:
        return { label: t.strengthWeak, color: 'text-red-600', bg: 'bg-red-500' };
      case 2:
        return { label: t.strengthFair, color: 'text-amber-600', bg: 'bg-amber-500' };
      case 3:
        return { label: t.strengthGood, color: 'text-blue-600', bg: 'bg-blue-500' };
      case 4:
        return { label: t.strengthStrong, color: 'text-emerald-600', bg: 'bg-emerald-500' };
      default:
        return { label: '', color: 'text-slate-400', bg: 'bg-slate-200' };
    }
  };

  const isPasswordMatch = useMemo(() => {
    if (!confirmPassword) return null;
    return password === confirmPassword;
  }, [password, confirmPassword]);

  // Handle Register Submit
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanFullName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();

    if (!cleanFullName) {
      setErrorMessage(t('auth:pleaseEnterYourFullName'));
      return;
    }
    if (!cleanEmail || !isEmailValid) {
      setErrorMessage(t('auth:pleaseEnterAValidEmail'));
      return;
    }
    if (password.length < 8) {
      setErrorMessage(t('auth:reqLength'));
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage(t('auth:passwordsDoNotMatch'));
      return;
    }
    if (!agreeTerms) {
      setErrorMessage(t('auth:mustAcceptTerms'));
      return;
    }

    setLoading(true);

    try {
      const account = await authApi.register({
        fullName: cleanFullName,
        email: cleanEmail,
        password,
        phone: cleanPhone || null,
      });

      // Đăng ký thành công -> Lưu account và chuyển sang màn hình OTP
      setRegisteredAccount(account);
      setResendCooldown(60);
      setOtpCode('');
      setOtpError(null);
      setOtpSuccess(false);
      setResendMessage(null);
    } catch (err: any) {
      const msg = err.message || 'Đăng ký không thành công.';
      // Nếu gửi mail ban đầu gặp sự cố nhưng Account đã được lưu ở PENDING_VERIFICATION
      if (msg.includes('Tài khoản chưa xác minh vẫn được giữ') || msg.includes('Chưa thể gửi email')) {
        setRegisteredAccount({
          accountId: 0,
          email: cleanEmail,
          fullName: cleanFullName,
          phone: cleanPhone || null,
          avatarUrl: null,
          status: 'PENDING_VERIFICATION',
          emailVerified: false,
          hasPassword: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        setResendCooldown(60);
        setOtpCode('');
        setOtpError(null);
        setOtpSuccess(false);
        setResendMessage('Tài khoản đã tạo thành công. Vui lòng bấm "Gửi lại mã OTP" bên dưới để nhận mã xác minh vào email.');
      } else {
        setErrorMessage(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  // Handle Verify OTP Submit
  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanOtp = otpCode.trim();
    if (!registeredAccount || cleanOtp.length !== 6) return;

    setOtpLoading(true);
    setOtpError(null);
    try {
      await authApi.verifyEmail(registeredAccount.email, cleanOtp);
      setOtpSuccess(true);
    } catch (err: any) {
      setOtpError(err.message || 'Mã OTP không đúng hoặc đã hết hạn.');
    } finally {
      setOtpLoading(false);
    }
  };

  // Handle Resend OTP (1 minute cooldown)
  const handleResendOtp = async () => {
    if (!registeredAccount || resendCooldown > 0 || resendLoading) return;

    setResendLoading(true);
    setOtpError(null);
    setResendMessage(null);
    try {
      const msg = await authApi.requestOtp(registeredAccount.email);
      setResendCooldown(60);
      setResendMessage(msg || t('auth:resendSuccess'));
    } catch (err: any) {
      setOtpError(err.message || 'Không thể gửi lại mã OTP. Vui lòng thử lại sau.');
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <div className="w-full lg:w-1/2 min-h-screen bg-slate-50 flex flex-col justify-between p-6 sm:p-10 xl:p-14 overflow-y-auto">
      {/* Top Header Bar */}
      <div className="flex items-center justify-between pb-6 border-b border-slate-200/80">
        {/* Brand Logo */}
        <div className="flex items-center space-x-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/25">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <span className="font-extrabold text-lg text-slate-900 tracking-tight">
              {t.brandName}
            </span>
          </div>
        </div>

        {/* Right Controls: Language Switcher & Already Registered Sign In Link */}
        <div className="flex items-center space-x-3">
          {/* Language Switcher Pill */}
          <div className="inline-flex p-1 bg-white rounded-xl border border-slate-200 shadow-2xs">
            <button
              type="button"
              onClick={() => onLanguageChange('vi')}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all flex items-center space-x-1 cursor-pointer ${
                lang === 'vi'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <span>🇻🇳</span>
              <span>VI</span>
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange('en')}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all flex items-center space-x-1 cursor-pointer ${
                lang === 'en'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <span>🇺🇸</span>
              <span>EN</span>
            </button>
          </div>

          {/* Already registered? Sign In */}
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="hidden sm:inline-flex items-center space-x-1 text-xs font-bold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-xl transition cursor-pointer border border-blue-200"
          >
            <span>{t.alreadyRegistered}</span>
            <span className="underline">{t.signInLink}</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="my-auto py-6 max-w-lg w-full mx-auto">
        <AnimatePresence mode="wait">
          {registeredAccount ? (
            otpSuccess ? (
              /* State 1: Verification Successful */
              <motion.div
                key="otp-verified"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.3 }}
                className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm text-center"
              >
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="w-10 h-10" />
                </div>

                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                  {t('auth:otpVerifiedSuccess', 'Xác minh tài khoản thành công!')}
                </h2>

                <p className="text-sm text-slate-600 mt-2">
                  Tài khoản của bạn đã được kích hoạt thành công. Bạn có thể đăng nhập ngay để bắt đầu sử dụng hệ thống HSMIBot.
                </p>

                <div className="my-5 py-2.5 px-4 bg-emerald-50 rounded-xl border border-emerald-200 font-mono text-sm font-semibold text-emerald-700 break-all">
                  {registeredAccount.email}
                </div>

                <button
                  type="button"
                  onClick={onSwitchToLogin}
                  className="w-full py-3.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md shadow-blue-600/25 flex items-center justify-center space-x-2 transition cursor-pointer"
                >
                  <span>{t('auth:goToLogin', 'Đăng nhập ngay')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </motion.div>
            ) : (
              /* State 2: OTP Entry & Verification Form */
              <motion.div
                key="register-otp-verification"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.3 }}
                className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm text-center"
              >
                {/* Header Icon */}
                <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center mx-auto mb-4 shadow-2xs">
                  <Mail className="w-8 h-8" />
                </div>

                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                  {t('auth:otpVerifyTitle', 'Xác minh tài khoản qua Email')}
                </h2>

                {/* Subtitle stating clearly that system is sending OTP to registering email */}
                <p className="text-xs sm:text-sm text-slate-600 mt-2">
                  {t('auth:otpVerifyDesc', 'Hệ thống đang gửi mã xác thực OTP (6 chữ số) đến email của bạn:')}
                </p>

                {/* Prominently displayed email */}
                <div className="my-3 py-2 px-4 bg-blue-50/80 rounded-xl border border-blue-200 text-center font-mono text-sm font-bold text-blue-700 break-all flex items-center justify-center space-x-2">
                  <Mail className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{registeredAccount.email}</span>
                </div>

                {/* Resend success notice */}
                <AnimatePresence>
                  {resendMessage && (
                    <motion.div
                      initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                      animate={{ opacity: 1, height: 'auto', marginBottom: 12 }}
                      exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                      className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-700 flex items-start space-x-2 text-left"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="flex-1 font-medium">{resendMessage}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Error alert notice */}
                <AnimatePresence>
                  {otpError && (
                    <motion.div
                      initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                      animate={{ opacity: 1, height: 'auto', marginBottom: 12 }}
                      exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                      className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700 flex items-start space-x-2 text-left"
                    >
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span className="flex-1 font-medium">{otpError}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* OTP Input Form */}
                <form onSubmit={handleVerifyOtp} className="space-y-4 text-left mt-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 text-center">
                      {t('auth:otpInputLabel', 'Mã xác thực OTP (6 chữ số)')} <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      autoFocus
                      value={otpCode}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setOtpCode(val);
                        setOtpError(null);
                      }}
                      placeholder="------"
                      className="w-full text-center tracking-[0.5em] font-mono font-extrabold text-2xl py-3 px-4 bg-white rounded-xl border-2 border-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/15 focus:outline-hidden transition shadow-2xs text-slate-900 placeholder:text-slate-300 placeholder:tracking-[0.5em]"
                    />
                    <p className="text-[11px] text-slate-500 text-center mt-2 leading-relaxed">
                      {t('auth:registerSuccessNote', 'Mã xác thực có hiệu lực 10 phút. Vui lòng kiểm tra hộp thư đến hoặc mục Thư rác (Spam).')}
                    </p>
                  </div>

                  {/* Verify button */}
                  <button
                    type="submit"
                    disabled={otpLoading || otpCode.trim().length !== 6}
                    className={`w-full py-3 px-5 rounded-xl text-white font-bold text-sm shadow-md flex items-center justify-center space-x-2 transition cursor-pointer ${
                      otpLoading || otpCode.trim().length !== 6
                        ? 'bg-slate-300 cursor-not-allowed shadow-none'
                        : 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/25'
                    }`}
                  >
                    {otpLoading ? (
                      <>
                        <RotateCw className="w-4 h-4 animate-spin" />
                        <span>{t('auth:verifyingOtp', 'Đang xác minh mã OTP...')}</span>
                      </>
                    ) : (
                      <>
                        <span>{t('auth:btnVerifyOtp', 'Xác minh & Tiếp tục')}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                {/* Resend OTP Section with 1-minute countdown */}
                <div className="mt-5 pt-4 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                  <div className="text-slate-500 flex items-center space-x-1.5 font-medium">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {resendCooldown > 0
                        ? (lang === 'vi' ? `Gửi lại mã sau ${resendCooldown}s` : `Resend code in ${resendCooldown}s`)
                        : (lang === 'vi' ? 'Chưa nhận được mã?' : 'Did not receive code?')}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={resendCooldown > 0 || resendLoading}
                    onClick={handleResendOtp}
                    className={`font-bold transition flex items-center space-x-1 cursor-pointer ${
                      resendCooldown > 0 || resendLoading
                        ? 'text-slate-400 cursor-not-allowed opacity-60'
                        : 'text-blue-600 hover:text-blue-700 hover:underline'
                    }`}
                  >
                    {resendLoading ? (
                      <>
                        <RotateCw className="w-3.5 h-3.5 animate-spin" />
                        <span>{lang === 'vi' ? 'Đang gửi lại...' : 'Resending...'}</span>
                      </>
                    ) : (
                      <>
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>
                          {resendCooldown > 0
                            ? (lang === 'vi' ? `Gửi lại mã OTP (${resendCooldown}s)` : `Resend OTP (${resendCooldown}s)`)
                            : (lang === 'vi' ? 'Gửi lại mã OTP' : 'Resend OTP')}
                        </span>
                      </>
                    )}
                  </button>
                </div>

                {/* Back to register form link */}
                <div className="mt-4 pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setRegisteredAccount(null);
                      setOtpCode('');
                      setOtpError(null);
                      setResendMessage(null);
                    }}
                    className="text-xs text-slate-500 hover:text-slate-800 transition font-medium cursor-pointer"
                  >
                    ← {t('auth:registerHeroBack', 'Thay đổi thông tin đăng ký')}
                  </button>
                </div>
              </motion.div>
            )
          ) : (
            /* Registration Form */
            <motion.div
              key="register-form"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3 }}
            >
              {/* Header Title */}
              <div className="mb-6">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-sans">
                  {t.createAccountHeader}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5">
                  {t.createAccountSubtext}
                </p>
              </div>

              {/* Error Alert Box */}
              <AnimatePresence>
                {errorMessage && (
                  <motion.div
                    initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                    animate={{ opacity: 1, height: 'auto', marginBottom: 16 }}
                    exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                    className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex items-start space-x-3 text-red-700"
                  >
                    <AlertCircle className="w-5 h-5 shrink-0 text-red-600 mt-0.5" />
                    <div className="flex-1 text-xs font-medium">{errorMessage}</div>
                  </motion.div>
                )}
              </AnimatePresence>

              <form onSubmit={handleRegister} className="space-y-4">
                {/* 1. Full Name (Họ và tên) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    {t.fullName} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t.fullNamePlaceholder}
                      required
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 focus:ring-3 focus:ring-blue-500/15 transition shadow-2xs font-medium"
                    />
                  </div>
                </div>

                {/* 2. Email (Địa chỉ Email) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    {t.emailAddress} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="user@example.com"
                      required
                      className={`w-full pl-10 pr-3.5 py-2.5 bg-white rounded-xl border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-3 transition shadow-2xs font-medium ${
                        email && !isEmailValid
                          ? 'border-red-300 focus:border-red-600 focus:ring-red-500/15'
                          : 'border-slate-300 focus:border-blue-600 focus:ring-blue-500/15'
                      }`}
                    />
                  </div>
                </div>

                {/* 3. Phone (Số điện thoại - Optional) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    {t('auth:phoneNumber')}
                  </label>
                  <div className="relative flex items-center">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={t('auth:phoneNumberPlaceholder')}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 focus:ring-3 focus:ring-blue-500/15 transition shadow-2xs font-medium"
                    />
                  </div>
                </div>

                {/* 4. Password (Mật khẩu) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    {t.password} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      required
                      minLength={8}
                      className="w-full pl-10 pr-10 py-2.5 bg-white rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 focus:ring-3 focus:ring-blue-500/15 transition shadow-2xs font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 text-slate-400 hover:text-slate-600 transition"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Password Strength Indicator */}
                  {password && (
                    <div className="mt-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">{t.passwordStrengthTitle}:</span>
                        <span className={`font-bold ${getStrengthLabel().color}`}>
                          {getStrengthLabel().label}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 h-1.5">
                        {[1, 2, 3, 4].map((level) => (
                          <div
                            key={level}
                            className={`rounded-full transition-all ${
                              strengthScore >= level ? getStrengthLabel().bg : 'bg-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 5. Confirm Password (Xác nhận mật khẩu) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    {t.confirmPassword} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••••••"
                      required
                      className={`w-full pl-10 pr-10 py-2.5 bg-white rounded-xl border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-3 transition shadow-2xs font-medium ${
                        isPasswordMatch === false
                          ? 'border-red-300 focus:border-red-600 focus:ring-red-500/15'
                          : isPasswordMatch === true
                          ? 'border-emerald-300 focus:border-emerald-600 focus:ring-emerald-500/15'
                          : 'border-slate-300 focus:border-blue-600 focus:ring-blue-500/15'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3.5 text-slate-400 hover:text-slate-600 transition"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {confirmPassword && (
                    <p className={`text-[11px] mt-1 font-medium ${isPasswordMatch ? 'text-emerald-600' : 'text-red-600'}`}>
                      {isPasswordMatch ? t.passwordMatch : t.passwordMismatch}
                    </p>
                  )}
                </div>

                {/* Terms Agreement Checkbox */}
                <div className="flex items-start space-x-2.5 pt-1">
                  <input
                    type="checkbox"
                    id="regAgreeTerms"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="mt-1 w-4 h-4 text-blue-600 rounded-md border-slate-300 focus:ring-blue-500"
                  />
                  <label htmlFor="regAgreeTerms" className="text-xs text-slate-600 leading-relaxed">
                    {t.agreeTermsPrefix}{' '}
                    <button
                      type="button"
                      onClick={() => setShowTermsModal(true)}
                      className="text-blue-600 hover:underline font-semibold"
                    >
                      {t.termsOfService}
                    </button>{' '}
                    {t.andConjunction}{' '}
                    <button
                      type="button"
                      onClick={() => setShowTermsModal(true)}
                      className="text-blue-600 hover:underline font-semibold"
                    >
                      {t.privacyPolicy}
                    </button>
                  </label>
                </div>

                {/* Submit Register Button */}
                <motion.button
                  type="submit"
                  disabled={loading}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  className="w-full py-3 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md shadow-blue-600/25 flex items-center justify-center space-x-2 transition cursor-pointer disabled:opacity-70 mt-2"
                >
                  {loading ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>{t('auth:registering')}</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>{t('auth:registerButton')}</span>
                    </>
                  )}
                </motion.button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Footer: Switch to Sign In */}
      <div className="pt-4 border-t border-slate-200/80 text-center">
        <p className="text-xs text-slate-600 font-medium">
          {t.alreadyHaveAccount}{' '}
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="text-blue-600 hover:underline font-bold"
          >
            {t.loginNow}
          </button>
        </p>
      </div>

      {/* Terms & Privacy Modal */}
      <TermsPrivacyModal
        isOpen={showTermsModal}
        onClose={() => setShowTermsModal(false)}
        lang={lang}
      />
    </div>
  );
};
