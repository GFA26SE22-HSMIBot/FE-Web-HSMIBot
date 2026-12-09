import { useAppTranslation } from '../../../i18n';
import React, { useState, useEffect, useRef } from 'react';
import { 
  User, 
  Mail, 
  Phone, 
  Clock, 
  ShieldCheck, 
  ShieldAlert, 
  KeyRound, 
  Camera, 
  Edit3, 
  Eye, 
  EyeOff, 
  Check, 
  X, 
  Save, 
  CheckCircle2, 
  Lock, 
  RefreshCw,
  Calendar,
  AlertCircle,
  Loader2,
  CloudOff
} from 'lucide-react';
import { Language, UserProfile } from '../../../types';
import { formatDateTime } from '../../../utils/dateTime';
import { BackendAccount, authApi } from '../../../services/authApi';
import { accountApi, resolveWebAvatarUrl } from '../../../services/accountApi';
import { BACKEND_RECOVERED_EVENT } from '../../../services/backendConnectivity';
import { UserProfileSkeleton } from '../../../components/ui/SkeletonShimmer';

/** Official 4-color Google emblem SVG shared by the Link Google card and modal. */
const GoogleBrandIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
  </svg>
);

interface UserProfileViewProps {
  lang: Language;
  currentUser: UserProfile;
  onUpdateUser: (updated: Partial<UserProfile>) => void;
  onLogout?: () => void;
}

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  lang,
  currentUser,
  onUpdateUser,
  onLogout
}) => {
  const { t, isVI } = useAppTranslation();

  // Loading & Error States
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRetrying, setIsRetrying] = useState<boolean>(false);
  const [hasLoadedProfile, setHasLoadedProfile] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Backend Account Data
  const [account, setAccount] = useState<BackendAccount>({
    accountId: 0,
    email: currentUser.email || '',
    fullName: currentUser.name || '',
    phone: null,
    avatarUrl: currentUser.avatar || null,
    status: 'ACTIVE',
    emailVerified: true,
    emailVerifiedAt: null,
    hasPassword: true,
    createdAt: undefined,
    updatedAt: undefined,
  });

  // Primary Mode: 'view' | 'edit'
  const [isEditing, setIsEditing] = useState<boolean>(false);

  // Edit Buffer Form State (for cancellation rollback)
  const [editForm, setEditForm] = useState<{
    fullName: string;
    phone: string;
    avatarUrl: string;
  }>({
    fullName: '',
    phone: '',
    avatarUrl: '',
  });

  // Toast Notification State
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error'>('success');
  const [isSaving, setIsSaving] = useState(false);

  // Password Change Form State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Google Link Identity State & Modal
  const [showGoogleLinkModal, setShowGoogleLinkModal] = useState(false);
  const [googleConfirmPassword, setGoogleConfirmPassword] = useState('');
  const [showGooglePwd, setShowGooglePwd] = useState(false);
  const [isLinkingGoogle, setIsLinkingGoogle] = useState(false);
  const [googleLinkError, setGoogleLinkError] = useState<string | null>(null);
  const [googleBtnReady, setGoogleBtnReady] = useState(false);
  const googleLinkBtnRef = useRef<HTMLDivElement>(null);
  const passwordRef = useRef('');
  passwordRef.current = googleConfirmPassword;

  // Initialize Google Identity Services (GIS) button in link modal
  useEffect(() => {
    if (!showGoogleLinkModal) {
      setGoogleBtnReady(false);
      return;
    }
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '455548771884-06o15dmvpdcl6jb3s5e8gj16vlq84r6e.apps.googleusercontent.com';

    const renderGsiLinkButton = (): boolean => {
      if (!window.google?.accounts?.id || !googleLinkBtnRef.current) return false;
      try {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async (response: { credential: string }) => {
            if (!response?.credential) return;
            const pwd = passwordRef.current;
            if (!pwd) {
              setGoogleLinkError(isVI ? 'Vui lòng nhập mật khẩu hiện tại trước khi chọn tài khoản Google.' : 'Please enter current password above before selecting Google account.');
              return;
            }
            setIsLinkingGoogle(true);
            setGoogleLinkError(null);
            try {
              const msg = await accountApi.linkGoogle({
                idToken: response.credential,
                currentPassword: pwd,
              });
              showToast(msg || t('user:googleLinkSuccess'));
              setShowGoogleLinkModal(false);
              setGoogleConfirmPassword('');
              fetchProfile();
            } catch (err: any) {
              setGoogleLinkError(err.message || (isVI ? 'Liên kết Google thất bại.' : 'Failed to link Google account.'));
            } finally {
              setIsLinkingGoogle(false);
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        googleLinkBtnRef.current.innerHTML = '';
        const containerWidth = googleLinkBtnRef.current.clientWidth || 360;
        window.google.accounts.id.renderButton(googleLinkBtnRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'left',
          width: Math.min(Math.max(containerWidth, 240), 400),
          locale: isVI ? 'vi' : 'en',
        });
        setGoogleBtnReady(true);
        return true;
      } catch (err) {
        console.warn('GIS link init error:', err);
        return false;
      }
    };

    if (renderGsiLinkButton()) return;

    const pollTimer = setInterval(() => {
      if (renderGsiLinkButton()) {
        clearInterval(pollTimer);
      }
    }, 200);
    const stopPollTimer = setTimeout(() => clearInterval(pollTimer), 6000);
    return () => {
      clearInterval(pollTimer);
      clearTimeout(stopPollTimer);
    };
  }, [showGoogleLinkModal, isVI]);

  // Password Success Modal State
  const [showPasswordSuccessModal, setShowPasswordSuccessModal] = useState(false);
  const [redirectCountdown, setRedirectCountdown] = useState(10);

  // Avatar Picker Modal
  const [showAvatarPickerModal, setShowAvatarPickerModal] = useState(false);
  const [tempAvatarInput, setTempAvatarInput] = useState('');
  const [avatarInputError, setAvatarInputError] = useState<string | null>(null);
  const [selectedAvatarFile, setSelectedAvatarFile] = useState<File | null>(null);
  const [selectedAvatarPreview, setSelectedAvatarPreview] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Fetch Current Account from Backend
  const fetchProfile = async (retry = false) => {
    if (retry) {
      setIsRetrying(true);
    } else {
      setIsLoading(true);
      setLoadError(null);
    }
    try {
      const data = await accountApi.getProfile();
      setAccount(data);
      setHasLoadedProfile(true);
      setLoadError(null);
      setEditForm({
        fullName: data.fullName || '',
        phone: data.phone || '',
        avatarUrl: data.avatarUrl || '',
      });
      // Synchronize with layout user profile
      onUpdateUser({
        name: data.fullName || data.email,
        email: data.email,
        avatar: resolveWebAvatarUrl(data.avatarUrl) || currentUser.avatar,
      });
    } catch (err: any) {
      setLoadError(err?.message || t('user:loadProfileFailed'));
    } finally {
      setIsLoading(false);
      setIsRetrying(false);
    }
  };

  useEffect(() => {
    void fetchProfile(false);

    const handleBackendRecovered = () => {
      void fetchProfile(true);
    };

    window.addEventListener(BACKEND_RECOVERED_EVENT, handleBackendRecovered);
    return () => {
      window.removeEventListener(BACKEND_RECOVERED_EVENT, handleBackendRecovered);
    };
  }, []);

  // Switch to edit mode with current profile data
  const handleStartEdit = () => {
    setEditForm({
      fullName: account.fullName || '',
      phone: account.phone || '',
      avatarUrl: account.avatarUrl || '',
    });
    setIsEditing(true);
  };

  // Cancel edit mode
  const handleCancelEdit = () => {
    setEditForm({
      fullName: account.fullName || '',
      phone: account.phone || '',
      avatarUrl: account.avatarUrl || '',
    });
    setIsEditing(false);
  };

  // Save changes to profile (PUT /api/accounts/me)
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm.fullName.trim()) {
      showToast('Họ tên không được để trống.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const updated = await accountApi.updateProfile({
        fullName: editForm.fullName,
        phone: editForm.phone || null,
        avatarUrl: editForm.avatarUrl || null,
      });

      setAccount(updated);
      onUpdateUser({
        name: updated.fullName,
        avatar: resolveWebAvatarUrl(updated.avatarUrl) || currentUser.avatar,
      });
      setIsEditing(false);
      showToast(t('user:profileUpdatedSuccessfully'));
    } catch (err: any) {
      showToast(err.message || 'Cập nhật thất bại.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Avatar Selection / Preset Handler - Automatically saves to Backend so it changes immediately
  const handleAvatarSelect = async (url: string) => {
    setEditForm(prev => ({ ...prev, avatarUrl: url }));
    setShowAvatarPickerModal(false);

    if (account) {
      setIsSaving(true);
      try {
        const updated = await accountApi.updateProfile({
          fullName: account.fullName,
          phone: account.phone || null,
          avatarUrl: url || null,
        });

        setAccount(updated);
        onUpdateUser({
          name: updated.fullName,
          avatar: resolveWebAvatarUrl(updated.avatarUrl) || toAbsoluteUrl('/avatars/robot-blue.jpg'),
        });
        showToast(isVI ? 'Đã đổi ảnh đại diện thành công.' : 'Avatar updated successfully.');
      } catch (err: any) {
        showToast(err?.message || (isVI ? 'Đổi ảnh đại diện thất bại.' : 'Failed to update avatar.'), 'error');
      } finally {
        setIsSaving(false);
      }
    }
  };

  const handleAvatarFileChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setAvatarInputError(null);
    if (!file) return;
    const validType = file.type === 'image/jpeg' || file.type === 'image/png' || /\.(jpe?g|png)$/i.test(file.name);
    if (!validType) {
      setAvatarInputError(isVI ? 'Chỉ hỗ trợ ảnh JPG hoặc PNG.' : 'Only JPG or PNG images are supported.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarInputError(isVI ? 'Ảnh vượt quá giới hạn 5 MB.' : 'Image exceeds the 5 MB limit.');
      return;
    }
    if (selectedAvatarPreview) {
      URL.revokeObjectURL(selectedAvatarPreview);
    }
    setSelectedAvatarFile(file);
    setSelectedAvatarPreview(URL.createObjectURL(file));
  };

  const handleUploadAvatarFile = async () => {
    if (!selectedAvatarFile) return;
    setIsUploadingAvatar(true);
    setAvatarInputError(null);
    try {
      const updated = await accountApi.uploadAvatar(selectedAvatarFile);
      setAccount(updated);
      setEditForm(prev => ({ ...prev, avatarUrl: updated.avatarUrl || '' }));
      onUpdateUser({
        name: updated.fullName,
        avatar: resolveWebAvatarUrl(updated.avatarUrl) || toAbsoluteUrl('/avatars/robot-blue.jpg'),
      });
      if (selectedAvatarPreview) {
        URL.revokeObjectURL(selectedAvatarPreview);
      }
      setSelectedAvatarFile(null);
      setSelectedAvatarPreview(null);
      setShowAvatarPickerModal(false);
      showToast(isVI ? 'Đã tải ảnh đại diện lên thành công.' : 'Avatar uploaded successfully.');
    } catch (err: any) {
      setAvatarInputError(err?.message || (isVI ? 'Tải ảnh đại diện thất bại.' : 'Avatar upload failed.'));
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  // Password Strength Calculation (Unicode >= 8 chars)
  const getPasswordStrength = (pwd: string) => {
    if (!pwd) return { score: 0, label: '', color: 'bg-slate-200', text: 'text-slate-400' };
    let score = 0;
    if (pwd.length >= 8) score += 1;
    if (/[A-Z]/.test(pwd)) score += 1;
    if (/[0-9]/.test(pwd)) score += 1;
    if (/[^A-Za-z0-9]/.test(pwd)) score += 1;

    switch (score) {
      case 1:
        return { score: 1, label: t.pwdStrengthWeak, color: 'bg-red-500', text: 'text-red-600' };
      case 2:
        return { score: 2, label: t.pwdStrengthFair, color: 'bg-amber-500', text: 'text-amber-600' };
      case 3:
        return { score: 3, label: t.pwdStrengthGood, color: 'bg-blue-500', text: 'text-blue-600' };
      case 4:
        return { score: 4, label: t.pwdStrengthStrong, color: 'bg-emerald-500', text: 'text-emerald-600' };
      default:
        return { score: 1, label: t.pwdStrengthWeak, color: 'bg-red-500', text: 'text-red-600' };
    }
  };

  const pwdStrength = getPasswordStrength(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;
  const isPasswordValid = newPassword.length >= 8 && passwordsMatch;

  // Change Password Handler (PUT /api/accounts/me/password)
  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);

    if (!currentPassword) {
      setPasswordError(t('user:pleaseEnterYourCurrentPassword'));
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError(t('user:newPasswordDoesNotMeet'));
      return;
    }
    if (!passwordsMatch) {
      setPasswordError(t('user:passwordsDoNotMatch'));
      return;
    }

    setIsUpdatingPassword(true);
    try {
      await accountApi.changePassword({
        currentPassword,
        newPassword,
      });

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswordSuccessModal(true);
      setRedirectCountdown(10);
    } catch (err: any) {
      setPasswordError(err.message || 'Đổi mật khẩu thất bại.');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // Auto redirect countdown when password success modal is shown
  useEffect(() => {
    if (!showPasswordSuccessModal) return;
    if (redirectCountdown <= 0) {
      handleConfirmReLogin();
      return;
    }
    const timer = setInterval(() => {
      setRedirectCountdown(prev => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [showPasswordSuccessModal, redirectCountdown]);

  const handleConfirmReLogin = () => {
    setShowPasswordSuccessModal(false);
    authApi.clearSession();
    if (onLogout) {
      onLogout();
    } else {
      window.location.reload();
    }
  };

  const toAbsoluteUrl = (path: string) => {
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    const origin = typeof window !== 'undefined' && window.location.origin ? window.location.origin : 'http://localhost:3000';
    return `${origin}${path.startsWith('/') ? '' : '/'}${path}`;
  };

  const AVATAR_PRESETS = [
    toAbsoluteUrl('/avatars/robot-blue.jpg'),
    toAbsoluteUrl('/avatars/robot-orange.jpg'),
    toAbsoluteUrl('/avatars/robot-pink.jpg'),
    toAbsoluteUrl('/avatars/robot-green.jpg'),
    toAbsoluteUrl('/avatars/robot-purple.jpg'),
  ];

  // Format UTC dates cleanly
  const formatDate = (isoString?: string | null) => formatDateTime(isoString, lang === 'vi');

  if (isLoading && !hasLoadedProfile && !isRetrying) {
    return <UserProfileSkeleton ariaLabel={t('user:loadingProfile')} />;
  }

  if (!hasLoadedProfile && loadError) {
    const isVI = lang === 'vi';
    return (
      <div className="p-6 max-w-4xl mx-auto animate-in fade-in duration-300">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs px-6 py-12 sm:px-10 text-center flex flex-col items-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-600 flex items-center justify-center mb-4">
            <CloudOff className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            {isVI ? 'Không thể tải thông tin tài khoản' : 'Unable to load account profile'}
          </h2>
          <p className="mt-2 text-sm text-slate-600 max-w-md leading-relaxed">
            {loadError}
          </p>
          {(currentUser.name || currentUser.email) && (
            <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">{currentUser.name || currentUser.email}</span>
              {currentUser.name && currentUser.email && (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="font-mono text-slate-500">{currentUser.email}</span>
                </>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => fetchProfile(true)}
            disabled={isRetrying}
            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 ${isRetrying ? 'animate-spin' : ''}`} />
            <span>
              {isRetrying
                ? (isVI ? 'Đang kết nối lại...' : 'Retrying...')
                : (isVI ? 'Thử lại' : 'Retry')}
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6 select-none animate-in fade-in duration-300">
      
      {/* TOAST ALERT NOTIFICATION */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-2xl border flex items-center space-x-3 text-xs font-bold transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 ${
            toastType === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 ring-1 ring-emerald-300'
              : 'bg-rose-50 text-rose-800 border-rose-200 ring-1 ring-rose-300'
          }`}
        >
          {toastType === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{toastMessage}</span>
        </div>
      )}

      {/* WARNING BANNER IF REFRESH FAILED AFTER INITIAL LOAD */}
      {loadError && hasLoadedProfile && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-center space-x-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchProfile(true)}
            disabled={isRetrying}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-amber-300 text-amber-900 rounded-lg font-bold hover:bg-amber-100/70 disabled:opacity-60 transition shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
            <span>{lang === 'vi' ? 'Thử lại' : 'Retry'}</span>
          </button>
        </div>
      )}

      {/* =========================================================================
          SECTION 1: HEADER SUMMARY CARD (Profile Overview)
         ========================================================================= */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden">
        
        {/* Top Decorative Banner */}
        <div className="h-28 bg-gradient-to-r from-blue-700 via-indigo-700 to-slate-900 relative px-6" />

        {/* Profile Header Main Content */}
        <div className="px-6 pb-6 pt-0 relative">
          
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 -mt-12">
            
            {/* Left: Avatar + Identity Info */}
            <div className="flex flex-col sm:flex-row items-center sm:items-end space-y-4 sm:space-y-0 sm:space-x-5">
              
              {/* Large Avatar with Floating Edit Camera Button */}
              <div className="relative group">
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl overflow-hidden border-4 border-white shadow-xl bg-slate-100 ring-1 ring-slate-200">
                  <img
                    src={resolveWebAvatarUrl(account.avatarUrl) || toAbsoluteUrl('/avatars/robot-blue.jpg')}
                    alt={account.fullName || 'User Avatar'}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = toAbsoluteUrl('/avatars/robot-blue.jpg');
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setShowAvatarPickerModal(true)}
                  title={t.changeAvatar}
                  className="absolute bottom-1 right-1 p-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-lg border-2 border-white transition transform hover:scale-110 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>

              {/* Name, Email & Account ID */}
              <div className="text-center sm:text-left space-y-1">
                <div className="flex items-center justify-center sm:justify-start space-x-2">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    {account.fullName || account.email}
                  </h1>
                  {account.emailVerified ? (
                    <span title={t('user:emailVerifiedBadge')} className="inline-flex">
                      <CheckCircle2 className="w-5 h-5 text-blue-600 fill-blue-50" />
                    </span>
                  ) : (
                    <span title={t('user:emailNotVerifiedBadge')} className="inline-flex">
                      <ShieldAlert className="w-5 h-5 text-amber-500" />
                    </span>
                  )}
                </div>

                <div className="text-xs text-slate-500 font-medium flex items-center justify-center sm:justify-start space-x-2">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-mono text-slate-700">{account.email}</span>
                </div>
              </div>

            </div>

            {/* Right: View / Edit Mode Toggle Button */}
            <div className="flex items-center justify-center sm:justify-end space-x-3">
              <div className="inline-flex p-1 bg-slate-100 rounded-2xl border border-slate-200 shadow-inner">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center space-x-2 cursor-pointer ${
                    !isEditing
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{t.btnViewMode}</span>
                </button>

                <button
                  type="button"
                  onClick={handleStartEdit}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center space-x-2 cursor-pointer ${
                    isEditing
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{t.btnEditMode}</span>
                </button>
              </div>
            </div>

          </div>

          {/* Horizontal Real Data Badges Row (From BE Fields) */}
          <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
            
            {/* Status */}
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center space-x-3">
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                account.status === 'ACTIVE'
                  ? 'bg-emerald-50 text-emerald-600'
                  : account.status === 'PENDING_VERIFICATION'
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-red-50 text-red-600'
              }`}>
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] uppercase font-mono font-bold text-slate-400 tracking-wider truncate">
                  {t('user:statusLabel')}
                </div>
                <div className={`text-xs font-mono font-black truncate ${
                  account.status === 'ACTIVE'
                    ? 'text-emerald-600'
                    : account.status === 'PENDING_VERIFICATION'
                    ? 'text-amber-600'
                    : 'text-red-600'
                }`}>
                  {account.status === 'ACTIVE'
                    ? t('user:statusActive')
                    : account.status === 'PENDING_VERIFICATION'
                    ? t('user:statusPending')
                    : t('user:statusInactive')}
                </div>
              </div>
            </div>

            {/* Account Created At */}
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center space-x-3">
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] uppercase font-mono font-bold text-slate-400 tracking-wider truncate">
                  {t('user:createdAtLabel')}
                </div>
                <div className="text-xs font-mono font-black text-slate-900 truncate">
                  {formatDate(account.createdAt)}
                </div>
              </div>
            </div>

          </div>

        </div>

      </div>

      {/* =========================================================================
          SECTION 2 & 3: VIEW PROFILE vs EDIT PROFILE (PUT /api/accounts/me)
         ========================================================================= */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs p-6 space-y-6">
        
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-black text-slate-900 flex items-center space-x-2">
              <User className="w-4 h-4 text-blue-600" />
              <span>{isEditing ? t.sectionEditProfile : t.sectionPersonalDetails}</span>
            </h2>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              {isEditing ? t('user:fillInNewIdentityDetails') : t.sectionPersonalDetailsSub}
            </p>
          </div>

          {!isEditing && (
            <button
              type="button"
              onClick={handleStartEdit}
              className="px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-2xl text-xs font-extrabold transition flex items-center space-x-2 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{t.btnEditInfo}</span>
            </button>
          )}
        </div>

        {/* VIEW MODE: REAL DATA FROM BE */}
        {!isEditing ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            
            {/* Full Name */}
            <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/70 space-y-1">
              <div className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center space-x-1.5">
                <User className="w-3.5 h-3.5 text-blue-600" />
                <span>{t.lblFullName}</span>
              </div>
              <div className="text-sm font-extrabold text-slate-900">{account.fullName || '—'}</div>
            </div>

            {/* Email (Fixed Identifier) */}
            <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/70 space-y-1">
              <div className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center space-x-1.5">
                <Mail className="w-3.5 h-3.5 text-indigo-600" />
                <span>{t.lblEmail}</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-sm font-mono font-extrabold text-slate-900">{account.email}</span>
                {account.emailVerified ? (
                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800">
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>{t('user:emailVerifiedBadge')}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800">
                    <X className="w-3 h-3 text-amber-600" />
                    <span>{t('user:emailNotVerifiedBadge')}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Phone Number */}
            <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/70 space-y-1">
              <div className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center space-x-1.5">
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t.lblPhone}</span>
              </div>
              <div className="text-sm font-mono font-extrabold text-slate-900">
                {account.phone || '—'}
              </div>
            </div>

            {/* Email Verified At */}
            <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/70 space-y-1">
              <div className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center space-x-1.5">
                <Clock className="w-3.5 h-3.5 text-purple-600" />
                <span>{t('user:emailVerifiedAtLabel')}</span>
              </div>
              <div className="text-sm font-mono font-semibold text-slate-800">
                {formatDate(account.emailVerifiedAt)}
              </div>
            </div>

            {/* Created At */}
            <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/70 space-y-1">
              <div className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center space-x-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-500" />
                <span>{t('user:createdAtLabel')}</span>
              </div>
              <div className="text-sm font-mono font-semibold text-slate-800">
                {formatDate(account.createdAt)}
              </div>
            </div>

            {/* Last Updated */}
            <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/70 space-y-1">
              <div className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center space-x-1.5">
                <RefreshCw className="w-3.5 h-3.5 text-blue-500" />
                <span>{t('user:updatedAtLabel')}</span>
              </div>
              <div className="text-sm font-mono font-semibold text-slate-800">
                {formatDate(account.updatedAt)}
              </div>
            </div>

          </div>
        ) : (
          /* EDIT MODE: PUT /api/accounts/me FORM */
          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              
              {/* Full Name Input (Required) */}
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                  {t.lblFullName} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    maxLength={255}
                    value={editForm.fullName}
                    onChange={(e) => setEditForm(prev => ({ ...prev, fullName: e.target.value }))}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
                  />
                </div>
              </div>

              {/* Email (Readonly - Fixed by Backend) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    {t.lblEmail}
                  </label>
                  <span className="text-[10px] text-slate-400 font-medium">
                    {t('user:cannotChangeEmailNotice')}
                  </span>
                </div>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    readOnly
                    value={account.email}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-500 cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Phone Input (Optional, max 30) */}
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                  {t.lblPhone}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    maxLength={30}
                    value={editForm.phone}
                    onChange={(e) => setEditForm(prev => ({ ...prev, phone: e.target.value }))}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
                  />
                </div>
              </div>

              {/* Avatar URL Input (Optional, max 255) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    {t('user:avatarUrlLabel')}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAvatarPickerModal(true)}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-800 transition cursor-pointer"
                  >
                    {t.changeAvatar}
                  </button>
                </div>
                <div className="relative">
                  <Camera className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    maxLength={255}
                    value={editForm.avatarUrl}
                    onChange={(e) => setEditForm(prev => ({ ...prev, avatarUrl: e.target.value }))}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
                  />
                </div>
              </div>

            </div>

            {/* Actions CTA Row */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-end space-x-3">
              <button
                type="button"
                onClick={handleCancelEdit}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                {t.btnCancel}
              </button>

              <button
                type="submit"
                disabled={isSaving}
                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-extrabold shadow-md shadow-blue-500/25 transition flex items-center space-x-2 cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{t('user:updatingProfile')}</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>{t.btnSaveChanges}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

      </div>

      {/* =========================================================================
          SECTION 4: CHANGE PASSWORD (PUT /api/accounts/me/password) & GOOGLE LINK
         ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Sub-Card 1: Change Password Form (7 Cols) */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 shadow-2xs p-6 space-y-5">
          
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-black text-slate-900 flex items-center space-x-2">
              <KeyRound className="w-4 h-4 text-blue-600" />
              <span>{t.sectionSecurity}</span>
            </h3>
            <p className="text-xs text-slate-500 font-medium mt-0.5">{t.sectionSecuritySub}</p>
          </div>

          {passwordError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={handleUpdatePassword} className="space-y-4">
            
            {/* Current Password Input */}
            <div className="space-y-1">
              <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                {t.lblCurrentPassword} <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showCurrentPwd ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPwd(!showCurrentPwd)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showCurrentPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* New Password Input */}
            <div className="space-y-1">
              <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                {t.lblNewPassword} <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showNewPwd ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={72}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPwd(!showNewPwd)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Dynamic Password Strength Meter */}
              {newPassword.length > 0 && (
                <div className="pt-2 space-y-1.5 animate-in fade-in">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-slate-500">Độ mạnh mật khẩu:</span>
                    <span className={`font-mono ${pwdStrength.text}`}>{pwdStrength.label}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 h-1.5">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`rounded-full transition-all duration-300 ${
                          pwdStrength.score >= step ? pwdStrength.color : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Confirm New Password Input */}
            <div className="space-y-1">
              <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                {t.lblConfirmPassword} <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showConfirmPwd ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={`w-full pl-10 pr-10 py-2.5 bg-slate-50 border rounded-xl text-xs font-mono text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 transition ${
                    confirmPassword.length > 0
                      ? passwordsMatch
                        ? 'border-emerald-500 focus:ring-emerald-500'
                        : 'border-red-400 focus:ring-red-400'
                      : 'border-slate-200 focus:ring-blue-500'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPwd(!showConfirmPwd)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showConfirmPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Match validation indicator */}
              {confirmPassword.length > 0 && (
                <div className="text-[11px] font-bold flex items-center space-x-1.5 pt-0.5">
                  {passwordsMatch ? (
                    <span className="text-emerald-600 flex items-center space-x-1">
                      <Check className="w-3.5 h-3.5" />
                      <span>{t('user:passwordsMatch')}</span>
                    </span>
                  ) : (
                    <span className="text-red-500 flex items-center space-x-1">
                      <X className="w-3.5 h-3.5" />
                      <span>{t('user:passwordsDoNotMatch')}</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Password Requirements Checklist */}
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 text-[11px] space-y-1.5">
              <div className="font-extrabold text-slate-600 uppercase tracking-wider text-[10px]">
                {t('user:securityRequirements')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-slate-500">
                <div className={`flex items-center space-x-1.5 ${newPassword.length >= 8 ? 'text-emerald-600 font-bold' : ''}`}>
                  {newPassword.length >= 8 ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <span className="w-1.5 h-1.5 rounded-full bg-slate-300 inline-block" />}
                  <span>{t.pwdReqLength}</span>
                </div>
                <div className={`flex items-center space-x-1.5 ${/[A-Z]/.test(newPassword) ? 'text-emerald-600 font-bold' : ''}`}>
                  {/[A-Z]/.test(newPassword) ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <span className="w-1.5 h-1.5 rounded-full bg-slate-300 inline-block" />}
                  <span>{t.pwdReqUpper}</span>
                </div>
                <div className={`flex items-center space-x-1.5 ${/[0-9]/.test(newPassword) ? 'text-emerald-600 font-bold' : ''}`}>
                  {/[0-9]/.test(newPassword) ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <span className="w-1.5 h-1.5 rounded-full bg-slate-300 inline-block" />}
                  <span>{t.pwdReqNumber}</span>
                </div>
                <div className={`flex items-center space-x-1.5 ${/[^A-Za-z0-9]/.test(newPassword) ? 'text-emerald-600 font-bold' : ''}`}>
                  {/[^A-Za-z0-9]/.test(newPassword) ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <span className="w-1.5 h-1.5 rounded-full bg-slate-300 inline-block" />}
                  <span>{t.pwdReqSpecial}</span>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isUpdatingPassword || !isPasswordValid}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-2 shadow-md cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isUpdatingPassword ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-blue-400" />
                  <span>{t('user:updatingPassword')}</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4 text-emerald-400" />
                  <span>{t('user:btnUpdatePassword')}</span>
                </>
              )}
            </button>

          </form>

        </div>

        {/* Sub-Card 2: Google Identity Link (POST /api/accounts/me/identities/google) (5 Cols) */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 shadow-2xs p-6 space-y-5">
          <div className="border-b border-slate-100 pb-3.5 flex items-center justify-between gap-3">
            <h3 className="text-sm font-black text-slate-900 flex items-center space-x-2.5">
              <span className="w-8 h-8 rounded-xl bg-slate-50 border border-slate-200/90 flex items-center justify-center shrink-0 shadow-2xs">
                <GoogleBrandIcon className="w-4 h-4" />
              </span>
              <span>{t('user:googleIdentityTitle')}</span>
            </h3>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={account.hasPassword === false}
              onClick={() => {
                setGoogleLinkError(null);
                setShowGoogleLinkModal(true);
              }}
              className="w-full py-3 px-4 bg-white hover:bg-blue-50/70 text-slate-800 hover:text-blue-700 border border-slate-200 hover:border-blue-300 rounded-2xl text-xs font-extrabold transition-all flex items-center justify-center space-x-2.5 cursor-pointer shadow-xs hover:shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <GoogleBrandIcon className="w-4 h-4 shrink-0" />
              <span>{t('user:btnLinkGoogle')}</span>
            </button>
            {account.hasPassword === false && (
              <p className="text-[11px] text-slate-500 text-center">
                {isVI ? 'Tài khoản này đang đăng nhập bằng Google.' : 'This account already signs in with Google.'}
              </p>
            )}
          </div>
        </div>

      </div>

      {/* =========================================================================
          MODALS
         ========================================================================= */}

      {/* 1. Avatar Picker Modal */}
      {showAvatarPickerModal && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowAvatarPickerModal(false)}
        >
          <div 
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-900 flex items-center space-x-2">
                <Camera className="w-4 h-4 text-blue-600" />
                <span>{t.changeAvatar}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAvatarPickerModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700">{isVI ? 'Chọn ảnh từ máy tính' : 'Choose image from computer'}</div>
              <div className="flex items-center gap-3 p-3 bg-slate-50 border border-dashed border-slate-300 rounded-2xl">
                {selectedAvatarPreview ? (
                  <img src={selectedAvatarPreview} alt="Avatar preview" className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200" />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <Camera className="w-5 h-5" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={handleAvatarFileChosen}
                    disabled={isUploadingAvatar}
                    className="block w-full text-xs text-slate-600 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                  />
                  <div className="text-[11px] text-slate-400 mt-1">
                    {isVI ? 'Định dạng JPG hoặc PNG, tối đa 5 MB' : 'JPG or PNG, max 5 MB'}
                  </div>
                </div>
                {selectedAvatarFile && (
                  <button
                    type="button"
                    disabled={isUploadingAvatar}
                    onClick={() => void handleUploadAvatarFile()}
                    className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-xs flex items-center gap-1.5 shrink-0"
                  >
                    {isUploadingAvatar && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isUploadingAvatar ? (isVI ? 'Đang tải...' : 'Uploading...') : (isVI ? 'Lưu ảnh' : 'Save')}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-xs font-bold text-slate-700">{t('user:avatarPresetChoice')}</div>
              <div className="grid grid-cols-5 gap-2.5">
                {AVATAR_PRESETS.map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void handleAvatarSelect(url)}
                    className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-transparent hover:border-blue-600 hover:scale-105 transition cursor-pointer bg-slate-100"
                  >
                    <img
                      src={url}
                      alt={`Preset ${idx}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-xs font-bold text-slate-700">{t('user:enterDirectAvatarUrl')}</div>
              {avatarInputError && (
                <div className="text-[11px] font-bold text-red-600 flex items-center space-x-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{avatarInputError}</span>
                </div>
              )}
              <div className="flex space-x-2">
                <input
                  type="url"
                  placeholder="https://images.unsplash.com/..."
                  value={tempAvatarInput}
                  onChange={(e) => {
                    setTempAvatarInput(e.target.value);
                    setAvatarInputError(null);
                  }}
                  className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = tempAvatarInput.trim();
                    if (!trimmed) {
                      setAvatarInputError(isVI ? 'Vui lòng nhập đường dẫn ảnh.' : 'Please enter image URL.');
                      return;
                    }
                    if (!/^https?:\/\/[^\s]+/i.test(trimmed)) {
                      setAvatarInputError(isVI ? 'Đường dẫn ảnh phải bắt đầu bằng http:// hoặc https://' : 'URL must start with http:// or https://');
                      return;
                    }
                    if (trimmed.length > 255) {
                      setAvatarInputError(isVI ? 'Đường dẫn ảnh không được vượt quá 255 ký tự.' : 'URL must not exceed 255 characters.');
                      return;
                    }
                    void handleAvatarSelect(trimmed);
                    setTempAvatarInput('');
                    setAvatarInputError(null);
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-xs"
                >
                  {isVI ? 'Áp dụng' : 'Apply'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Link Google Account Modal (POST /api/accounts/me/identities/google) */}
      {showGoogleLinkModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setShowGoogleLinkModal(false)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200/90 shadow-2xl max-w-[440px] w-full overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 pt-6 pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div className="flex items-center space-x-3">
                <div className="w-11 h-11 rounded-2xl bg-slate-50 border border-slate-200/90 flex items-center justify-center shrink-0 shadow-2xs">
                  <GoogleBrandIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    {t('user:googleIdentityTitle')}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono truncate max-w-[270px]">
                    {account.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGoogleLinkModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                aria-label={t.btnCancel}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              {googleLinkError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-center space-x-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{googleLinkError}</span>
                </div>
              )}

              {/* Step 1: Current Password */}
              <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-2.5">
                <div className="flex items-center space-x-2">
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-black flex items-center justify-center shrink-0 transition-colors ${
                      googleConfirmPassword.trim()
                        ? 'bg-emerald-600 text-white'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    {googleConfirmPassword.trim() ? <Check className="w-3 h-3" /> : '1'}
                  </span>
                  <label className="text-xs font-bold text-slate-800">
                    {t('user:googleCurrentPasswordLabel')} <span className="text-rose-500">*</span>
                  </label>
                </div>

                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showGooglePwd ? 'text' : 'password'}
                    required
                    value={googleConfirmPassword}
                    onChange={(e) => {
                      setGoogleConfirmPassword(e.target.value);
                      if (googleLinkError) setGoogleLinkError(null);
                    }}
                    className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-900 shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGooglePwd(!showGooglePwd)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showGooglePwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Step 2: Select Google Account */}
              <div
                className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                  googleConfirmPassword.trim()
                    ? 'border-blue-200 bg-blue-50/30'
                    : 'border-slate-200/80 bg-slate-50/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2">
                    <span
                      className={`w-5 h-5 rounded-full text-[11px] font-black flex items-center justify-center shrink-0 transition-colors ${
                        googleConfirmPassword.trim()
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      2
                    </span>
                    <span className="text-xs font-bold text-slate-800">
                      {isVI ? 'Chọn tài khoản Google trùng email' : 'Select matching Google account'}
                    </span>
                  </div>
                </div>

                <div className="relative rounded-xl overflow-hidden min-h-[44px] flex items-center justify-center">
                  <div
                    ref={googleLinkBtnRef}
                    className="min-h-[44px] flex items-center justify-center w-full"
                  />
                  {!googleBtnReady && (
                    <span className="text-xs text-slate-400 py-2">
                      {isVI ? 'Đang tải nút đăng nhập Google...' : 'Loading Google Sign-In...'}
                    </span>
                  )}
                  {!googleConfirmPassword.trim() && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center space-x-2 bg-white/90 backdrop-blur-[1.5px] border border-dashed border-slate-300 rounded-xl px-3">
                      <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="text-[11px] font-semibold text-slate-500">
                        {isVI ? 'Nhập mật khẩu ở bước 1 để mở khóa' : 'Enter your password in step 1 to unlock'}
                      </span>
                    </div>
                  )}
                </div>

                {isLinkingGoogle && (
                  <div className="flex items-center justify-center space-x-2 text-xs font-bold text-blue-600 animate-pulse pt-1">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t('user:linkingGoogle')}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                {isVI ? 'Chỉ liên kết Google dùng cùng email trên' : 'Matches your current account email'}
              </span>
              <button
                type="button"
                onClick={() => setShowGoogleLinkModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer shadow-2xs"
              >
                {t.btnCancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Password Changed Success Modal */}
      {showPasswordSuccessModal && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={handleConfirmReLogin}
        >
          <div 
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-5 text-center animate-in zoom-in-95 relative"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Close Button (X) */}
            <div className="flex justify-end -mt-2 -mr-2">
              <button
                type="button"
                onClick={handleConfirmReLogin}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                title={t('user:pwdModalBtnClose')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Glowing Success Icon */}
            <div className="w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-200/80 text-emerald-600 flex items-center justify-center mx-auto shadow-sm shadow-emerald-500/10">
              <ShieldCheck className="w-9 h-9" />
            </div>

            {/* Title & Subtitle */}
            <div className="space-y-1.5">
              <h3 className="text-lg font-black text-slate-900 tracking-tight">
                {t('user:pwdModalTitle')}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {t('user:pwdModalSubtitle')}
              </p>
            </div>

            {/* Security Explanation Box */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-left space-y-2 text-xs text-slate-700">
              <div className="font-extrabold text-slate-900 flex items-center space-x-1.5">
                <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Chính sách bảo mật hệ thống</span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {t('user:pwdModalSecurityNote')}
              </p>
              <p className="text-[11px] text-slate-800 font-semibold pt-1 border-t border-slate-200/70">
                {t('user:pwdModalInstruction')}
              </p>
            </div>

            {/* Countdown notice */}
            <div className="text-[11px] font-mono text-slate-400">
              {t('user:pwdModalAutoRedirect', { seconds: redirectCountdown })}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleConfirmReLogin}
                className="w-full sm:flex-1 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-extrabold transition shadow-md cursor-pointer flex items-center justify-center space-x-2"
              >
                <KeyRound className="w-4 h-4 text-emerald-400" />
                <span>{t('user:pwdModalBtnLogin')}</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmReLogin}
                className="w-full sm:w-auto px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                <span>{t('user:pwdModalBtnClose')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export { UserProfileView as UserProfilePage };
