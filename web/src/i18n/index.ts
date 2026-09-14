import i18n from 'i18next';
import { initReactI18next, useTranslation as useI18nTranslation } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { vi } from '../locales/vi';
import { en } from '../locales/en';
import { Language } from '../types';

export const defaultNS = 'common';
export const resources = {
  vi: {
    translation: vi,
    common: vi.common,
    auth: vi.auth,
    slam: vi.slam,
    patrol: vi.patrol,
    face: vi.face,
    fire: vi.fire,
    user: vi.user,
  },
  en: {
    translation: en,
    common: en.common,
    auth: en.auth,
    slam: en.slam,
    patrol: en.patrol,
    face: en.face,
    fire: en.fire,
    user: en.user,
  },
} as const;

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'vi',
    defaultNS: 'translation',
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'hsmibot_lang',
      caches: ['localStorage'],
    },
    interpolation: {
      escapeValue: false, // React already escapes values
    },
    react: {
      useSuspense: false,
    },
  });

export default i18n;

/**
 * Custom hook cung cấp translation helper tiện lợi, type-safe
 */
export function useAppTranslation(ns?: string) {
  const { t, i18n: i18nInstance } = useI18nTranslation(ns);
  const currentLang = (i18nInstance.language?.startsWith('en') ? 'en' : 'vi') as Language;

  const setLanguage = (lang: Language) => {
    i18nInstance.changeLanguage(lang);
    localStorage.setItem('hsmibot_lang', lang);
  };

  return {
    t,
    i18n: i18nInstance,
    currentLang,
    isVI: currentLang === 'vi',
    setLanguage,
  };
}

export { translations } from './translations';
