import React, { useState } from 'react';
import { 
  Globe, 
  ArrowLeft, 
  Check, 
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import { MobileLanguage } from '../types';
import { mobileTranslations } from '../i18n/translations';

interface LanguageScreenProps {
  lang: MobileLanguage;
  onLanguageChange: (newLang: MobileLanguage) => void;
  onBack: () => void;
}

export const LanguageScreen: React.FC<LanguageScreenProps> = ({
  lang,
  onLanguageChange,
  onBack
}) => {
  const t = mobileTranslations[lang];

  const [showModal, setShowModal] = useState(false);
  const [selectedTargetLang, setSelectedTargetLang] = useState<MobileLanguage>(lang);

  const supportedLanguages = [
    {
      code: 'vi' as MobileLanguage,
      flag: '🇻🇳',
      nativeName: 'Tiếng Việt',
      englishName: 'Vietnamese',
      region: 'Việt Nam (VN)'
    },
    {
      code: 'en' as MobileLanguage,
      flag: '🇺🇸',
      nativeName: 'English',
      englishName: 'English (US)',
      region: 'United States (US)'
    }
  ];

  const handleLanguageClick = (targetCode: MobileLanguage) => {
    if (targetCode === lang) return; // Already active
    setSelectedTargetLang(targetCode);
    setShowModal(true);
  };

  const handleConfirmSwitch = () => {
    onLanguageChange(selectedTargetLang);
    setShowModal(false);
  };

  return (
    <div className="p-4 space-y-4 pb-6 select-none relative">
      
      {/* Current Active Language Banner */}
      <div className="p-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-3xl text-white shadow-md shadow-blue-500/20 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center text-xl shadow-xs">
            {lang === 'vi' ? '🇻🇳' : '🇺🇸'}
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-blue-200 tracking-wider">
              {lang === 'vi' ? 'Ngôn ngữ hiện tại' : 'Active Language'}
            </div>
            <div className="text-xs font-black">
              {lang === 'vi' ? 'Tiếng Việt (Mặc định)' : 'English (US Active)'}
            </div>
          </div>
        </div>
        <span className="px-2 py-1 rounded-full bg-white/20 text-[10px] font-mono font-black">
          {lang.toUpperCase()}
        </span>
      </div>

      {/* Language List Options */}
      <div className="space-y-2.5">
        <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 px-1">
          {lang === 'vi' ? 'Ngôn ngữ được hỗ trợ' : 'Supported Languages'}
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-100">
          {supportedLanguages.map((item) => {
            const isCurrent = lang === item.code;

            return (
              <button
                key={item.code}
                type="button"
                onClick={() => handleLanguageClick(item.code)}
                className={`w-full p-4 flex items-center justify-between transition text-left cursor-pointer ${
                  isCurrent ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center space-x-3.5">
                  <div className="w-10 h-10 rounded-2xl bg-slate-100 flex items-center justify-center text-2xl shadow-2xs border border-slate-200/60">
                    {item.flag}
                  </div>
                  <div>
                    <div className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <span>{item.nativeName}</span>
                      {isCurrent && (
                        <span className="px-1.5 py-0.2 rounded text-[8px] font-mono font-bold bg-blue-600 text-white uppercase">
                          {lang === 'vi' ? 'Đang dùng' : 'In use'}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 font-medium">
                      {item.englishName} • {item.region}
                    </div>
                  </div>
                </div>

                <div className="flex items-center">
                  {isCurrent ? (
                    <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-xs">
                      <Check className="w-3.5 h-3.5" />
                    </div>
                  ) : (
                    <div className="w-5 h-5 rounded-full border-2 border-slate-300"></div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Confirmation Modal - Displayed in the CURRENT SYSTEM LANGUAGE */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xs w-full p-5 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 space-y-4">
            
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto text-2xl shadow-xs">
              {selectedTargetLang === 'vi' ? '🇻🇳' : '🇺🇸'}
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-sm font-black text-slate-900">
                {t.confirmChangeLangTitle}
              </h3>
              <p className="text-xs text-slate-500 font-medium leading-relaxed">
                {selectedTargetLang === 'en' 
                  ? t.confirmChangeLangMsgToEn 
                  : t.confirmChangeLangMsgToVi}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="py-2.5 px-3 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 transition cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                onClick={handleConfirmSwitch}
                className="py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-md shadow-blue-500/25 cursor-pointer"
              >
                {t.confirmBtn}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
