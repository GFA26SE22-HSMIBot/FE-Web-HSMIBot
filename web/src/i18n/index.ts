import i18n from 'i18next';
import { initReactI18next, useTranslation as useI18nTranslation } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { vi } from '../locales/vi';
import { en } from '../locales/en';
import { translations } from './translations';
import { Language } from '../types';

export const defaultNS = 'common';
export const resources = {
  vi: {
    translation: vi,
    common: vi.common,
    status: vi.status,
    auth: vi.auth,
    workflow: vi.workflow,
    scheduler: vi.scheduler,
    slam: vi.slam,
    patrol: vi.patrol,
    face: vi.face,
    fire: vi.fire,
    incidents: vi.incidents,
    telemetry: vi.telemetry,
    settings: vi.settings,
    user: vi.user,
  },
  en: {
    translation: en,
    common: en.common,
    status: en.status,
    auth: en.auth,
    workflow: en.workflow,
    scheduler: en.scheduler,
    slam: en.slam,
    patrol: en.patrol,
    face: en.face,
    fire: en.fire,
    incidents: en.incidents,
    telemetry: en.telemetry,
    settings: en.settings,
    user: en.user,
  },
} as const;

const initialLang = (typeof window !== 'undefined' && localStorage.getItem('hsmibot_lang') === 'en') ? 'en' : 'vi';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    lng: initialLang,
    fallbackLng: 'vi',
    defaultNS: 'translation',
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'hsmibot_lang',
      caches: ['localStorage'],
    },
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });

export default i18n;

export type TranslationDictionary = typeof vi;

/**
 * Standard typed useAppTranslation hook with hybrid function & property access support
 */
export function useAppTranslation(ns?: string) {
  const { t: i18nT, i18n: i18nInstance } = useI18nTranslation(ns);
  const currentLang = (i18nInstance.language?.startsWith('en') ? 'en' : 'vi') as Language;

  const setLanguage = (lang: Language) => {
    i18nInstance.changeLanguage(lang);
    localStorage.setItem('hsmibot_lang', lang);
  };

  /**
   * Helper mapping backend status enums to localized strings
   */
  const translateStatus = (statusCode?: string): string => {
    if (!statusCode) return '';
    const key = `status:${statusCode}`;
    const result = i18nT(key);
    return result !== key ? result : (i18nT(statusCode) !== statusCode ? i18nT(statusCode) : statusCode);
  };

  /**
   * Helper mapping step type enums to localized strings
   */
  const translateStepType = (stepType?: string): string => {
    if (!stepType) return '';
    const key = `status:step_${stepType}`;
    const result = i18nT(key);
    return result !== key ? result : (i18nT(`step_${stepType}`) !== `step_${stepType}` ? i18nT(`step_${stepType}`) : stepType);
  };

  /**
   * Helper mapping role enums
   */
  const translateRole = (role?: string): string => {
    if (!role) return '';
    const key = `status:role_${role}`;
    const result = i18nT(key);
    return result !== key ? result : (i18nT(`role_${role}`) !== `role_${role}` ? i18nT(`role_${role}`) : role);
  };

  /**
   * Helper mapping severity enums
   */
  const translateSeverity = (sev?: string): string => {
    if (!sev) return '';
    const key = `status:${sev}`;
    const result = i18nT(key);
    return result !== key ? result : (i18nT(sev) !== sev ? i18nT(sev) : sev);
  };

  // Hybrid function/proxy supporting both t('key') and legacy t.key
  const dict = translations[currentLang] || translations.vi;
  const tCallable: any = (key: string, options?: any) => {
    return i18nT(key, options);
  };

  const tProxy = new Proxy(tCallable, {
    get(target, prop: string) {
      if (prop in target) {
        return (target as any)[prop];
      }
      return (dict as any)[prop] || prop;
    }
  });

  return {
    t: tProxy as typeof i18nT & TranslationDictionary & Record<string, any>,
    i18n: i18nInstance,
    currentLang,
    isVI: currentLang === 'vi',
    setLanguage,
    translateStatus,
    translateStepType,
    translateRole,
    translateSeverity,
  };
}

export { translations } from './translations';
