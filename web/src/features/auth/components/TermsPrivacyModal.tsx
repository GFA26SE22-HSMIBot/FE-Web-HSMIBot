import { useAppTranslation } from '../../../i18n';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ShieldCheck, FileText, Lock, CheckCircle2, EyeOff } from 'lucide-react';
import { Language } from '../../../types';

interface TermsPrivacyModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  initialTab?: 'terms' | 'privacy';
}

export const TermsPrivacyModal: React.FC<TermsPrivacyModalProps> = ({
  isOpen,
  onClose,
  lang,
  initialTab = 'privacy'
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  const [tab, setTab] = useState<'terms' | 'privacy'>(initialTab);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">
                {t('auth:legalTermsDataPrivacyPolicy')}
              </h3>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Tab Selector */}
          <div className="flex border-b border-slate-100 bg-slate-50 p-1">
            <button
              onClick={() => setTab('privacy')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${
                tab === 'privacy' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('auth:privacyPolicyZerocloud')}
            </button>
            <button
              onClick={() => setTab('terms')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${
                tab === 'terms' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('auth:termsOfService')}
            </button>
          </div>

          {/* Modal Body */}
          <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-600 leading-relaxed font-medium">
            {tab === 'privacy' ? (
              <>
                <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-2xl flex items-start space-x-3 text-blue-900">
                  <Lock className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-xs">{isVI ? 'Lưu trữ an toàn ngay trên thiết bị' : 'Zero-Knowledge Local Storage'}</div>
                    <p className="text-[11px] text-blue-700 mt-0.5">
                      {t('auth:cameraStreams3dLidarPoint')}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900">1. Thu thập & Xử lý Dữ liệu Cảm biến</h4>
                  <p>
                    Robot sử dụng cảm biến quét không gian 360°, camera thông minh và cảm biến môi trường chỉ nhằm mục đích di chuyển tự động và phát hiện sự cố nguy hiểm trong khuôn viên nhà bạn.
                  </p>
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900">2. Quyền Kiểm soát của Chủ sở hữu</h4>
                  <p>
                    Bạn có toàn quyền vô hiệu hóa camera, thiết lập vùng hạn chế đi vào hoặc xóa hoàn toàn dữ liệu nhận diện khuôn mặt bất cứ lúc nào từ Bảng điều khiển.
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900">1. Trách nhiệm Vận hành Robot</h4>
                  <p>
                    Chủ sở hữu cần đảm bảo đường đi trong nhà không có dây điện vướng víu hoặc chất lỏng gây hại cho thiết bị.
                  </p>
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900">2. Cập nhật Phần mềm & Hệ thống Robot</h4>
                  <p>
                    Các bản cập nhật bảo mật và tính năng di chuyển thông minh sẽ được tải về tự động qua kênh truyền mã hóa an toàn khi robot đang ở trạm sạc.
                  </p>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-slate-100 flex justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition cursor-pointer"
            >
              {t('auth:iUnderstandClose')}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
