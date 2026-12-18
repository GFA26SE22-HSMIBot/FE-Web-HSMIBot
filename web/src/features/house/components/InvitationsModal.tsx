import React, { useState, useEffect } from 'react';
import { X, Mail, Check, Ban, Clock, Loader2, Home, RefreshCw, AlertCircle } from 'lucide-react';
import { houseApi, HouseInvitationView } from '../../../services';
import { useAppTranslation } from '../../../i18n';
import { useModalFocus } from '../../../components/ui/useModalFocus';
import { formatDateTime } from '../../../utils/dateTime';

interface InvitationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAcceptedSuccess: () => void;
}

export const InvitationsModal: React.FC<InvitationsModalProps> = ({
  isOpen,
  onClose,
  onAcceptedSuccess,
}) => {
  const [invitations, setInvitations] = useState<HouseInvitationView[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const { isVI } = useAppTranslation();
  const panel = useModalFocus(isOpen, onClose);

  const fetchInvitations = async (silent = false) => {
    if (!silent) setLoading(true);
    if (!silent) setFeedbackMsg(null);
    try {
      const res = await houseApi.listMyInvitations('PENDING', 0, 50);
      setInvitations(res.items || []);
    } catch {
      if (!silent) {
        setFeedbackMsg({ text: isVI ? 'Chưa tải được lời mời. Vui lòng thử lại.' : 'Could not load invitations. Please try again.', type: 'error' });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchInvitations(false);

      // Auto-polling real-time mỗi 3 giây khi modal đang mở
      const pollInterval = setInterval(() => {
        fetchInvitations(true);
      }, 3000);

      const handleFocus = () => {
        fetchInvitations(true);
      };

      const handleVisibility = () => {
        if (document.visibilityState === 'visible') {
          fetchInvitations(true);
        }
      };

      window.addEventListener('focus', handleFocus);
      document.addEventListener('visibilitychange', handleVisibility);

      return () => {
        clearInterval(pollInterval);
        window.removeEventListener('focus', handleFocus);
        document.removeEventListener('visibilitychange', handleVisibility);
      };
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAccept = async (invitationId: number) => {
    setActionLoadingId(invitationId);
    setFeedbackMsg(null);
    try {
      await houseApi.acceptInvitation(invitationId);
      setFeedbackMsg({ text: isVI ? 'Bạn đã tham gia ngôi nhà.' : 'You joined the home.', type: 'success' });
      // Chờ một chút rồi thông báo thành công và đóng modal
      setTimeout(() => {
        onAcceptedSuccess();
        onClose();
      }, 700);
    } catch {
      setFeedbackMsg({ text: isVI ? 'Chưa thể tham gia nhà. Vui lòng kiểm tra lại lời mời.' : 'Could not join the home. Please check your invitation.', type: 'error' });
      setActionLoadingId(null);
    }
  };

  const handleReject = async (invitationId: number) => {
    setActionLoadingId(invitationId);
    setFeedbackMsg(null);
    try {
      await houseApi.rejectInvitation(invitationId);
      setInvitations(prev => prev.filter(item => item.invitationId !== invitationId));
      setFeedbackMsg({ text: isVI ? 'Đã từ chối lời mời.' : 'Invitation declined.', type: 'success' });
    } catch {
      setFeedbackMsg({ text: isVI ? 'Chưa từ chối được lời mời. Vui lòng thử lại.' : 'Could not decline the invitation. Please try again.', type: 'error' });
    } finally {
      setActionLoadingId(null);
    }
  };

  const formatDate = (dateStr: string) => formatDateTime(dateStr, isVI);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        ref={panel} role="dialog" aria-modal="true" aria-labelledby="invitation-title" tabIndex={-1}
        className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden outline-none animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-emerald-50/70 to-teal-50/50">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center text-white shadow-md shadow-teal-500/20">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h3 id="invitation-title" className="text-base font-bold text-slate-900">{isVI ? 'Lời mời tham gia nhà' : 'Home invitations'}</h3>
              <p className="text-xs text-slate-500">{isVI ? 'Các lời mời được chủ nhà gửi tới email của bạn' : 'Invitations sent to your email by home owners'}</p>
            </div>
          </div>
          <div className="flex items-center space-x-1">
            <button
              onClick={() => fetchInvitations(false)}
              disabled={loading}
              title={isVI ? "Tải lại danh sách" : "Reload invitations"}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              aria-label={isVI ? 'Đóng' : 'Close'}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {feedbackMsg && (
            <div className={`p-3 text-xs font-semibold rounded-xl border flex items-center space-x-2 ${
              feedbackMsg.type === 'success' 
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
                : 'bg-red-50 text-red-800 border-red-200'
            }`}>
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{feedbackMsg.text}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-2 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
              <p className="text-xs font-medium">{isVI ? 'Đang kiểm tra lời mời...' : 'Checking invitations...'}</p>
            </div>
          ) : invitations.length === 0 && feedbackMsg?.type === 'error' ? null : invitations.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-3 bg-slate-50 rounded-2xl border border-slate-100">
              <div className="w-12 h-12 rounded-full bg-slate-200 flex items-center justify-center text-slate-400 mx-auto">
                <Mail className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-800">{isVI ? 'Không có lời mời nào' : 'No pending invitations'}</p>
                <p className="text-xs text-slate-500 max-w-xs mx-auto">
                  {isVI ? 'Hiện tại không có lời mời nào đang chờ xử lý gửi tới email của bạn. Hãy nhờ chủ nhà gửi lời mời đến email đã đăng ký.' : 'There are currently no pending invitations sent to your email. Ask the home owner to invite you.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {invitations.map((item) => (
                <div 
                  key={item.invitationId}
                  className="p-4 rounded-xl border border-slate-200 bg-white hover:border-teal-300 transition-all shadow-2xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center space-x-3">
                      <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-center text-teal-700 shrink-0">
                        <Home className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <h4 className="text-sm font-bold text-slate-900">{item.houseName}</h4>
                        <p className="text-xs text-slate-500 flex items-center space-x-1 mt-0.5">
                          <Mail className="w-3 h-3 text-slate-400" />
                          <span>{isVI ? 'Gửi tới:' : 'Sent to:'} {item.invitedEmail}</span>
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-amber-50 text-amber-700 border border-amber-200">
                      {isVI ? 'Chờ xác nhận' : 'Pending'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <div className="flex items-center space-x-1 text-slate-400 text-[11px]">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{isVI ? 'Hạn:' : 'Expires:'} {formatDate(item.expiresAt)}</span>
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => handleReject(item.invitationId)}
                        disabled={actionLoadingId === item.invitationId}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-slate-600 font-bold transition flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>{isVI ? 'Từ chối' : 'Decline'}</span>
                      </button>

                      <button
                        onClick={() => handleAccept(item.invitationId)}
                        disabled={actionLoadingId === item.invitationId}
                        className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold transition shadow-xs flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                      >
                        {actionLoadingId === item.invitationId ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        <span>{isVI ? 'Chấp nhận' : 'Accept'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-xl transition cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
