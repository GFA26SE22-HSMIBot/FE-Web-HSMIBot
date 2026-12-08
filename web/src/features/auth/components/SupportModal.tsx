import { useAppTranslation } from '../../../i18n';
import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Headphones, Phone, Mail, MessageSquare, ExternalLink, HelpCircle, CheckCircle } from 'lucide-react';
import { Language } from '../../../types';

interface SupportModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
}

export const SupportModal: React.FC<SupportModalProps> = ({ isOpen, onClose, lang }) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden"
        >
          {/* Header */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                <Headphones className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {t('auth:247HardwarePairingSupport')}
                </h3>
                <p className="text-[11px] text-slate-500 font-medium">
                  {t('auth:ros2RoboticsEngineeringTeamOn')}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-5 space-y-4">
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2 text-xs">
              <div className="font-bold text-slate-900 flex items-center space-x-1.5">
                <HelpCircle className="w-4 h-4 text-blue-600" />
                <span>{t('auth:whereToFindYourHardware')}</span>
              </div>
              <ul className="space-y-1 text-slate-600 list-disc list-inside text-[11px]">
                <li>{t('auth:underTheBasePlateOf')}</li>
                <li>{t('auth:qrCodeCardInsideThe')}</li>
                <li>{t('auth:frontVisorDisplayDuringFirst')}</li>
              </ul>
            </div>

            {/* Contact Channels */}
            <div className="space-y-2">
              <a
                href="tel:19008899"
                className="p-3 rounded-2xl bg-blue-50/70 hover:bg-blue-50 border border-blue-200 flex items-center justify-between text-xs transition"
              >
                <div className="flex items-center space-x-2.5">
                  <Phone className="w-4 h-4 text-blue-600" />
                  <div>
                    <div className="font-bold text-slate-900">{t('auth:vipRoboticsHotline')}</div>
                    <div className="text-[11px] text-blue-600 font-mono">1900 8899 • Miễn phí 24/7</div>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-1 bg-white rounded-lg border border-blue-200 text-blue-700">
                  {t('auth:call')}
                </span>
              </a>

              <a
                href="mailto:support@hsmibot.io"
                className="p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-between text-xs transition"
              >
                <div className="flex items-center space-x-2.5">
                  <Mail className="w-4 h-4 text-slate-700" />
                  <div>
                    <div className="font-bold text-slate-900">{isVI ? 'Hỗ trợ qua Email' : 'Email Support'}</div>
                    <div className="text-[11px] text-slate-500">support@hsmibot.io</div>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-slate-400" />
              </a>
            </div>
          </div>

          <div className="p-4 border-t border-slate-100 flex justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              {t('auth:close')}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
