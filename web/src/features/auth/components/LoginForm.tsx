import { useAppTranslation } from '../../../i18n';
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Mail, 
  Lock, 
  Eye, 
  EyeOff, 
  X, 
  ArrowRight, 
  AlertCircle, 
  Cpu, 
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';
import { Language, UserProfile } from '../../../types';
import { ForgotPasswordModal } from './ForgotPasswordModal';
import { authApi } from '../../../services/authApi';
import { houseApi } from '../../../services/houseApi';

interface LoginFormProps {
  lang: Language;
  onLanguageChange: (lang: Language) => void;
  onLoginSuccess: (user: UserProfile) => void;
  onSwitchToRegister?: () => void;
}

export const LoginForm: React.FC<LoginFormProps> = ({
  lang,
  onLanguageChange,
  onLoginSuccess,
  onSwitchToRegister
}) => {
  const { t } = useAppTranslation();

  // Form Fields - clean state without mock hardcoded values
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // UI States
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);

  // Google Sign-In States
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [googleToken, setGoogleToken] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [googleLinkWarning, setGoogleLinkWarning] = useState<string | null>(null);
  const [gisLoaded, setGisLoaded] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  // Initialize Google Identity Services (GIS)
  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '455548771884-06o15dmvpdcl6jb3s5e8gj16vlq84r6e.apps.googleusercontent.com';

    const renderGsiButton = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      try {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async (response: { credential: string }) => {
            if (response?.credential) {
              await handleGoogleLogin(response.credential);
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        googleBtnRef.current.innerHTML = '';
        const containerWidth = googleBtnRef.current.clientWidth || 360;
        const btnWidth = Math.min(Math.max(containerWidth, 200), 400);

        window.google.accounts.id.renderButton(googleBtnRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'rectangular',
          logo_alignment: 'left',
          width: btnWidth,
          locale: lang === 'vi' ? 'vi' : 'en',
        });
        setGisLoaded(true);
      } catch (err) {
        console.warn('GIS init error:', err);
      }
    };

    if (window.google?.accounts?.id) {
      renderGsiButton();
    } else {
      const timer = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(timer);
          renderGsiButton();
        }
      }, 200);
      const timeout = setTimeout(() => clearInterval(timer), 6000);
      return () => {
        clearInterval(timer);
        clearTimeout(timeout);
      };
    }
  }, [lang]);

  // Submit Login with Email & Password
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMessage(t('auth:pleaseEnterEmailOrUsername', 'Vui lòng nhập Email hoặc Tên người dùng.'));
      return;
    }
    if (!password) {
      setErrorMessage(t('auth:pleaseEnterPassword', 'Vui lòng nhập Mật khẩu.'));
      return;
    }

    setLoading(true);

    try {
      const { user } = await authApi.login(cleanEmail, password);
      if (user.systemRole !== 'ADMIN') {
        const housesPage = await houseApi.listMyHouses(0, 50).catch(() => null);
        const items = housesPage?.items || [];
        const hasOwner = items.some((h) => h.membership?.role === 'OWNER');
        const hasMember = items.some((h) => h.membership?.role === 'MEMBER');
        if (hasMember && !hasOwner) {
          await authApi.logout();
          throw new Error(
            lang === 'vi'
              ? 'Tài khoản thành viên (Member) chỉ được đăng nhập trên ứng dụng Mobile.'
              : 'Member accounts can only sign in on the Mobile app.'
          );
        }
      }
      onLoginSuccess(user);
    } catch (err: any) {
      setErrorMessage(err.message || 'Đăng nhập không thành công.');
    } finally {
      setLoading(false);
    }
  };

  // Submit Login with Google ID Token
  const handleGoogleLogin = async (tokenToUse?: string) => {
    const token = (tokenToUse || googleToken).trim();
    if (!token) {
      setGoogleError(t('auth:googleIdTokenPlaceholder', 'Vui lòng nhập Google ID Token.'));
      return;
    }

    setGoogleLoading(true);
    setGoogleError(null);
    setGoogleLinkWarning(null);

    try {
      const { user } = await authApi.loginWithGoogle(token);
      if (user.systemRole !== 'ADMIN') {
        const housesPage = await houseApi.listMyHouses(0, 50).catch(() => null);
        const items = housesPage?.items || [];
        const hasOwner = items.some((h) => h.membership?.role === 'OWNER');
        const hasMember = items.some((h) => h.membership?.role === 'MEMBER');
        if (hasMember && !hasOwner) {
          await authApi.logout();
          throw new Error(
            lang === 'vi'
              ? 'Tài khoản thành viên (Member) chỉ được đăng nhập trên ứng dụng Mobile.'
              : 'Member accounts can only sign in on the Mobile app.'
          );
        }
      }
      setShowGoogleModal(false);
      onLoginSuccess(user);
    } catch (err: any) {
      const msg = err.message || 'Đăng nhập bằng Google không thành công.';
      if (msg.includes('liên kết') || msg.includes('GOOGLE_LINK_REQUIRED')) {
        setGoogleLinkWarning(msg);
      } else {
        setGoogleError(msg);
        setErrorMessage(msg);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="w-full lg:w-1/2 min-h-screen bg-slate-50 flex flex-col justify-between p-6 sm:p-10 xl:p-14 overflow-y-auto">
      {/* Top Header Bar inside Form Container */}
      <div className="flex items-center justify-between pb-6 border-b border-slate-200/80">
        {/* Mobile / Compact App Logo */}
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

        {/* Top-Right: Language Switcher, System Status Pill & Switch to Mobile Button */}
        <div className="flex items-center space-x-2.5">
          {/* Language Switcher Pill */}
          <div className="inline-flex p-1 bg-white rounded-xl border border-slate-200 shadow-2xs">
            <button
              onClick={() => onLanguageChange('vi')}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all flex items-center space-x-1 ${
                lang === 'vi'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <span>🇻🇳</span>
              <span>VI</span>
            </button>
            <button
              onClick={() => onLanguageChange('en')}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all flex items-center space-x-1 ${
                lang === 'en'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <span>🇺🇸</span>
              <span>EN</span>
            </button>
          </div>

          {/* System Status Pill */}
          <div className="hidden sm:flex items-center space-x-1.5 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-[11px] font-semibold text-emerald-800">
              {t.systemOnline}
            </span>
          </div>
        </div>
      </div>

      {/* Main Content Form Card */}
      <motion.div 
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="my-auto py-8 max-w-lg w-full mx-auto"
      >
        {/* Welcome Greeting */}
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-sans">
            {t.welcomeBack}
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            {t.loginSubtext}
          </p>
        </div>

        {/* Segmented Tab Switcher */}
        <div className="relative flex bg-slate-200/80 p-1 rounded-xl mb-6 border border-slate-300/50">
          <button
            type="button"
            className="relative z-10 flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg text-center text-slate-900 bg-white shadow-xs"
          >
            <span className="relative z-10">{t.tabLogin}</span>
          </button>

          <button
            type="button"
            onClick={onSwitchToRegister}
            className="relative z-10 flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg text-center text-slate-600 hover:text-slate-900 cursor-pointer transition-colors"
          >
            <span className="relative z-10">{t.tabRegister}</span>
          </button>
        </div>

        {/* Google Link Warning Alert */}
        <AnimatePresence>
          {googleLinkWarning && (
            <motion.div
              initial={{ opacity: 0, height: 0, marginBottom: 0 }}
              animate={{ opacity: 1, height: 'auto', marginBottom: 16 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start space-x-3 text-amber-800"
            >
              <AlertCircle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
              <div className="flex-1 text-xs">
                <p className="font-bold mb-0.5">{t('auth:googleLinkRequiredTitle', 'Tài khoản cần liên kết mật khẩu')}</p>
                <p>{googleLinkWarning}</p>
              </div>
              <button 
                onClick={() => setGoogleLinkWarning(null)} 
                className="text-amber-400 hover:text-amber-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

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
              <button 
                onClick={() => setErrorMessage(null)} 
                className="text-red-400 hover:text-red-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* LOGIN FORM */}
        <form onSubmit={handleLogin} className="space-y-4">
            {/* Email / Username Input */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                {t.emailOrUsername}
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.emailPlaceholder}
                  className="w-full pl-10 pr-9 py-2.5 bg-white rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 focus:ring-3 focus:ring-blue-500/15 transition shadow-2xs font-medium"
                />
                {email && (
                  <button
                    type="button"
                    onClick={() => setEmail('')}
                    className="absolute right-3 text-slate-400 hover:text-slate-600 p-0.5 rounded-md hover:bg-slate-100"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Password Input */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  {t.password}
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                >
                  {t.forgotPassword}
                </button>
              </div>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.passwordPlaceholder}
                  className="w-full pl-10 pr-10 py-2.5 bg-white rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 focus:ring-3 focus:ring-blue-500/15 transition shadow-2xs font-medium"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Checkbox Row: Remember Me */}
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center space-x-2 text-xs font-medium text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded-md border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>{t.rememberMe}</span>
              </label>
            </div>

            {/* Primary Sign In Button with Framer Motion Spring */}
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
                  <span>{t.signingIn}</span>
                </>
              ) : (
                <>
                  <span>{t.signInButton}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </motion.button>

            {/* Divider */}
            <div className="relative my-4 flex items-center justify-center">
              <div className="border-t border-slate-200 w-full" />
              <span className="bg-slate-50 px-3 text-xs font-semibold text-slate-600 absolute">
                {t.orContinueWith}
              </span>
            </div>

            {/* SSO Google Sign-In Area */}
            <div className="space-y-2 pt-1">
              {googleLoading && (
                <div className="w-full py-3 px-4 rounded-xl border border-blue-200 bg-blue-50/80 text-blue-700 text-xs font-semibold flex items-center justify-center space-x-2">
                  <span className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                  <span>{t('auth:verifyingGoogle', 'Đang xác thực tài khoản Google...')}</span>
                </div>
              )}

              {/* Native Google Identity Services Button */}
              <div
                ref={googleBtnRef}
                className={`w-full flex justify-center ${googleLoading ? 'hidden' : ''} ${!gisLoaded ? 'hidden' : ''}`}
                style={{ minHeight: '44px' }}
              />

              {/* Fallback button shown if GIS script is still loading or blocked */}
              {!gisLoaded && !googleLoading && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.google?.accounts?.id) {
                      window.google.accounts.id.prompt();
                    } else {
                      setShowGoogleModal(true);
                    }
                  }}
                  className="w-full flex items-center justify-center space-x-3 py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-2xs transition hover:border-slate-400 cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98Z"
                    />
                  </svg>
                  <span>{t('auth:signInWithGoogle', 'Đăng nhập bằng tài khoản Google')}</span>
                </button>
              )}

              {/* Developer / Manual token fallback */}
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setGoogleError(null);
                    setGoogleLinkWarning(null);
                    setShowGoogleModal(true);
                  }}
                  className="text-[11px] text-slate-400 hover:text-slate-600 hover:underline transition"
                >
                  {t('auth:manualTokenLogin', 'Đăng nhập bằng Token thủ công / Nhà phát triển')}
                </button>
              </div>
            </div>
          </form>
      </motion.div>

      {/* Bottom Footer Text */}
      <div className="pt-4 border-t border-slate-200/80 text-center">
        <p className="text-xs text-slate-600 font-medium">
          {t.noAccountPrompt}{' '}
          <button
            type="button"
            onClick={onSwitchToRegister}
            className="font-bold text-blue-600 hover:text-blue-700 hover:underline inline-block cursor-pointer"
          >
            {t.pairNewRobotPrompt}
          </button>
        </p>
      </div>

      {/* Forgot Password Modal */}
      <ForgotPasswordModal
        isOpen={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        lang={lang}
      />

      {/* Google Sign-In Modal */}
      <AnimatePresence>
        {showGoogleModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!googleLoading) setShowGoogleModal(false);
              }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs"
            />

            {/* Modal Box */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10"
            >
              {/* Header */}
              <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50/50">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 shadow-2xs flex items-center justify-center">
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98Z"
                      />
                    </svg>
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base text-slate-900">
                      {t('auth:googleSignInModalTitle', 'Đăng nhập với Google')}
                    </h3>
                    <p className="text-xs text-slate-500">
                      HSMIBot RS256 Identity Authentication
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGoogleModal(false)}
                  disabled={googleLoading}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-6 space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  {t('auth:googleSignInModalDesc', 'Đăng nhập nhanh và an toàn qua Google OAuth 2.0. Hệ thống xác thực bằng Google ID Token (RS256) chuẩn hóa theo chính sách HSMIBot.')}
                </p>

                {/* Conflict / Link required Alert (409) */}
                {googleLinkWarning && (
                  <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start space-x-2.5 text-amber-800 text-xs">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold">{t('auth:googleLinkRequiredTitle', 'Tài khoản cần liên kết mật khẩu')}</p>
                      <p className="leading-relaxed">{googleLinkWarning}</p>
                    </div>
                  </div>
                )}

                {/* Standard Error Alert */}
                {googleError && (
                  <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start space-x-2.5 text-red-700 text-xs">
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                    <span>{googleError}</span>
                  </div>
                )}

                {/* Input Google ID Token */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      {t('auth:googleIdTokenLabel', 'Google ID Token (JWT)')} <span className="text-red-500">*</span>
                    </label>
                  </div>
                  <textarea
                    rows={4}
                    value={googleToken}
                    onChange={(e) => {
                      setGoogleToken(e.target.value);
                      setGoogleError(null);
                      setGoogleLinkWarning(null);
                    }}
                    placeholder={t('auth:googleIdTokenPlaceholder', 'Dán chuỗi Google ID Token (eyJhbGciOiJSUzI1NiIsImtpZCI6...)')}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition resize-none"
                  />
                  <p className="text-[11px] text-slate-400">
                    {t('auth:googleIdTokenHelp', 'Nhập Google ID Token hợp lệ từ Google Sign-In SDK hoặc môi trường phát triển.')}
                  </p>
                  {import.meta.env.VITE_GOOGLE_CLIENT_ID && (
                    <p className="text-[10px] text-slate-400 font-mono truncate" title={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
                      Client ID: {import.meta.env.VITE_GOOGLE_CLIENT_ID}
                    </p>
                  )}
                </div>

                <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-[11px] text-blue-700 leading-relaxed">
                  💡 {t('auth:googleLinkRequiredTip', 'Lưu ý: Nếu email Google của bạn đã được đăng ký bằng mật khẩu trước đây, vui lòng đăng nhập bằng mật khẩu và liên kết Google trong mục Hồ sơ cá nhân (Profile).')}
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end space-x-2.5 px-6 py-4 bg-slate-50 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowGoogleModal(false)}
                  disabled={googleLoading}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200/60 transition cursor-pointer"
                >
                  {t('common:cancel', 'Hủy')}
                </button>
                <button
                  type="button"
                  onClick={() => handleGoogleLogin()}
                  disabled={googleLoading || !googleToken.trim()}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/20 flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  {googleLoading ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>{t('auth:verifyingGoogle', 'Đang xác thực Google...')}</span>
                    </>
                  ) : (
                    <>
                      <span>{t('auth:btnGoogleLogin', 'Xác thực & Đăng nhập')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
