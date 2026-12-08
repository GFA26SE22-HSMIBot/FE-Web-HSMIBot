import { useAppTranslation } from './i18n';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Language, UserProfile } from './types';
import { LoginHero, LoginForm, RegisterHero, RegisterForm } from './features/auth';
import { AppLayoutSkeleton } from './layouts/MainLayout/AppLayoutSkeleton';
import { authApi } from './services/authApi';
import { retryDynamicImport } from './utils/lazyWithRetry';

const loadAppLayout = () =>
  retryDynamicImport(() => import('./layouts/MainLayout').then((m) => ({ default: m.AppLayout })));
const LazyAppLayout = React.lazy(loadAppLayout);

export default function App() {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity, i18n } = useAppTranslation();
  // Global Language state (Default to Vietnamese 'vi' as requested, toggleable to 'en')
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem('hsmibot_lang');
    return (saved === 'en' || saved === 'vi') ? saved : 'vi';
  });

  // Keep i18n in sync with state & local storage
  useEffect(() => {
    if (i18n.language !== lang) {
      i18n.changeLanguage(lang);
    }
  }, [lang, i18n]);

  // Auth Screen Mode: 'login' | 'register'
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  // Authenticated user state
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('hsmibot_user');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  // Kiểm tra phiên đăng nhập tự động qua refresh token cookie nếu localStorage trống
  const [isCheckingSession, setIsCheckingSession] = useState(() => {
    if (!currentUser) return true;
    if (authApi.getAccessToken() && currentUser.systemRole === 'USER') return false;
    return true;
  });

  useEffect(() => {
    let mounted = true;
    const bootGen = authApi.getAuthGeneration();
    if (!currentUser) {
      authApi.refresh()
        .then(() => {
          if (!mounted || authApi.getAuthGeneration() !== bootGen) return;
          const restored = localStorage.getItem('hsmibot_user');
          if (restored) {
            try {
              setCurrentUser(JSON.parse(restored));
            } catch {}
          }
        })
        .catch(() => {
          // Không có refresh token hợp lệ -> hiển thị màn hình đăng nhập
        })
        .finally(() => {
          if (mounted && authApi.getAuthGeneration() === bootGen) setIsCheckingSession(false);
        });
    } else if (authApi.getAccessToken()) {
      // Rehydrate the system role from BE before rendering routes: the cached
      // house role is not a system-admin permission and may be stale.
      authApi.getMe()
        .then((account) => {
          if (!mounted || authApi.getAuthGeneration() !== bootGen) return;
          const stored = localStorage.getItem('hsmibot_user');
          const cached = stored ? JSON.parse(stored) as UserProfile : currentUser;
          const verified: UserProfile = {
            ...cached,
            name: account.fullName || account.email,
            email: account.email,
            systemRole: account.systemRole || 'USER',
            hasPassword: account.hasPassword,
          };
          localStorage.setItem('hsmibot_user', JSON.stringify(verified));
          setCurrentUser(verified);
        })
        .catch(() => {
          if (!mounted || authApi.getAuthGeneration() !== bootGen) return;
          // Keep the session usable, but unknown legacy sessions get no admin access.
          if (!authApi.getAccessToken()) {
            setCurrentUser(null);
            return;
          }
          const safeUser = { ...currentUser, systemRole: 'USER' as const };
          setCurrentUser(safeUser);
          localStorage.setItem('hsmibot_user', JSON.stringify(safeUser));
        })
        .finally(() => {
          if (mounted && authApi.getAuthGeneration() === bootGen) setIsCheckingSession(false);
        });
    } else {
      const safeUser = { ...currentUser, systemRole: 'USER' as const };
      setCurrentUser(safeUser);
      localStorage.setItem('hsmibot_user', JSON.stringify(safeUser));
      setIsCheckingSession(false);
    }

    const handleSessionExpired = () => {
      setCurrentUser(null);
    };

    window.addEventListener('hsmibot:session-expired', handleSessionExpired);
    return () => {
      mounted = false;
      window.removeEventListener('hsmibot:session-expired', handleSessionExpired);
    };
  }, []);

  // Preload AppLayout bundle quietly while the user is on the auth screen
  useEffect(() => {
    if (currentUser) return;
    const timer = window.setTimeout(() => {
      void loadAppLayout().catch(() => undefined);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [currentUser]);

  // Handle language switch
  const handleLanguageChange = (newLang: Language) => {
    setLang(newLang);
    localStorage.setItem('hsmibot_lang', newLang);
    i18n.changeLanguage(newLang);
  };

  // Handle Login success
  const handleLoginSuccess = (user: UserProfile) => {
    localStorage.setItem('hsmibot_active_tab', 'dashboard');
    try {
      window.history.replaceState(null, '', '#dashboard');
    } catch (e) {
      window.location.hash = 'dashboard';
    }
    setCurrentUser(user);
    localStorage.setItem('hsmibot_user', JSON.stringify(user));
  };

  // Handle Logout
  const handleLogout = () => {
    localStorage.setItem('hsmibot_active_tab', 'dashboard');
    try {
      window.history.replaceState(null, '', window.location.pathname);
    } catch (e) {
      window.location.hash = '';
    }
    setCurrentUser(null);
    void authApi.logout();
  };

  // Nếu đang kiểm tra phiên làm việc ban đầu
  if (isCheckingSession) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#F8FAFC]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-semibold text-slate-500">
            {isVI ? 'Đang khởi tạo phiên làm việc...' : 'Initializing session...'}
          </span>
        </div>
      </div>
    );
  }

  // If user is authenticated, show Full HSMIBot OS Portal Layout
  if (currentUser) {
    return (
      <React.Suspense fallback={<AppLayoutSkeleton lang={lang} />}>
        <LazyAppLayout
          currentUser={currentUser}
          onLogout={handleLogout}
          lang={lang}
          onLanguageChange={handleLanguageChange}
        />
      </React.Suspense>
    );
  }

  // Split-Screen Experience: Login or Multi-Step Registration
  return (
    <div className="flex min-h-screen w-full bg-[#F8FAFC] overflow-x-hidden">
      <AnimatePresence initial={false} mode="wait">
        {authMode === 'login' ? (
          <motion.div
            key="login-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="flex min-h-screen w-full"
          >
            {/* 1. Left Hero Panel (Interactive SVG Butler Robot Visual & 360 LiDAR Telemetry) */}
            <LoginHero lang={lang} />

            {/* 2. Right Form Container (Login, Biometrics, Quick Fill) */}
            <LoginForm
              lang={lang}
              onLanguageChange={handleLanguageChange}
              onLoginSuccess={handleLoginSuccess}
              onSwitchToRegister={() => setAuthMode('register')}
            />
          </motion.div>
        ) : (
          <motion.div
            key="register-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="flex min-h-screen w-full"
          >
            {/* 1. Left Hero Panel for Registration (Showcase & 3 Feature Bullet Badges) */}
            <RegisterHero lang={lang} />

            {/* 2. Right Form Container (Multi-step Registration & Robot Activation) */}
            <RegisterForm
              lang={lang}
              onLanguageChange={handleLanguageChange}
              onLoginSuccess={handleLoginSuccess}
              onSwitchToLogin={() => setAuthMode('login')}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
