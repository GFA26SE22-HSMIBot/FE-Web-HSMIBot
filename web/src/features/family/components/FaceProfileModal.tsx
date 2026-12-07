import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScanFace, X, UploadCloud, Trash2, ShieldCheck, CheckCircle2,
  AlertCircle, LoaderCircle, Power, ImagePlus, User, RefreshCw, Eye
} from 'lucide-react';
import { MemberView } from '../../../services/houseApi';
import {
  faceProfileApi, FaceProfileView, FaceImageView, FaceStatus
} from '../../../services/faceProfileApi';
import {
  ENROLLMENT_SLOT_COUNT,
  enrollmentErrorTip,
  enrollmentFileError,
  enrollmentSlotFromMessage,
  enrollmentSlotHints,
  resizeEnrollmentImage,
} from '../faceEnrollment';
import { Language } from '../../../types';
import { FaceProfileModalSkeleton } from '../../../components/ui/SkeletonShimmer';

interface FaceProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  houseId: number;
  member: MemberView | null;
  isOwner: boolean;
  isSelf: boolean;
  lang: Language;
}

export interface CachedMemberFaceProfile {
  profile: FaceProfileView | null;
  hasProfile: boolean;
  imageUrls: Record<number, string>;
  fetchedAt: number;
}

// Module-level persistent caches that keep data across modal opens/closes & route switches
export const faceProfileCache = new Map<string, CachedMemberFaceProfile>();
export const faceImageBlobCache = new Map<number, string>();

/**
 * Prefetch member face profile into module cache
 */
export async function prefetchFaceProfile(houseId: number, memberId: number): Promise<void> {
  if (!houseId || !memberId) return;
  const key = `${houseId}:${memberId}`;
  if (faceProfileCache.has(key)) return;

  try {
    const data = await faceProfileApi.getFaceProfile(houseId, memberId);
    const newUrls: Record<number, string> = {};
    if (data.images && data.images.length > 0) {
      await Promise.all(
        data.images.map(async (img) => {
          let url = faceImageBlobCache.get(img.imageId);
          if (!url) {
            try {
              const blob = await faceProfileApi.downloadFaceImage(houseId, memberId, img.imageId);
              url = URL.createObjectURL(blob);
              faceImageBlobCache.set(img.imageId, url);
            } catch {
              // ignore
            }
          }
          if (url) newUrls[img.imageId] = url;
        })
      );
    }
    faceProfileCache.set(key, {
      profile: data,
      hasProfile: true,
      imageUrls: newUrls,
      fetchedAt: Date.now(),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('FACE_PROFILE_NOT_FOUND') || msg.includes('Chưa có hồ sơ')) {
      faceProfileCache.set(key, {
        profile: null,
        hasProfile: false,
        imageUrls: {},
        fetchedAt: Date.now(),
      });
    }
  }
}

export const FaceProfileModal: React.FC<FaceProfileModalProps> = ({
  isOpen,
  onClose,
  houseId,
  member,
  isOwner,
  isSelf,
  lang,
}) => {
  const vi = lang === 'vi';
  const slotInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const hints = enrollmentSlotHints(vi);

  const cacheKey = member && houseId ? `${houseId}:${member.houseMemberId}` : '';
  const initialCached = cacheKey ? faceProfileCache.get(cacheKey) : undefined;

  const [loading, setLoading] = useState<boolean>(() => !initialCached);
  const [profile, setProfile] = useState<FaceProfileView | null>(() => initialCached?.profile || null);
  const [hasProfile, setHasProfile] = useState<boolean>(() => initialCached ? initialCached.hasProfile : true);
  const [imageUrls, setImageUrls] = useState<Record<number, string>>(() => initialCached ? { ...initialCached.imageUrls } : {});
  const [loadingImages, setLoadingImages] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [slots, setSlots] = useState<Array<File | null>>(() => Array(ENROLLMENT_SLOT_COUNT).fill(null));
  const [slotPreviews, setSlotPreviews] = useState<Array<string | null>>(() => Array(ENROLLMENT_SLOT_COUNT).fill(null));
  const [slotErrors, setSlotErrors] = useState<string[]>(() => Array(ENROLLMENT_SLOT_COUNT).fill(''));
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [deletingImageId, setDeletingImageId] = useState<number | null>(null);

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Can the current user modify this member's face profile?
  const canManage = isOwner || isSelf;

  const fetchImages = useCallback(async (memberId: number, images: FaceImageView[]) => {
    if (!images || images.length === 0) {
      setImageUrls({});
      return {};
    }
    const newUrls: Record<number, string> = {};
    const toDownload: FaceImageView[] = [];

    images.forEach((img) => {
      const cachedUrl = faceImageBlobCache.get(img.imageId);
      if (cachedUrl) {
        newUrls[img.imageId] = cachedUrl;
      } else {
        toDownload.push(img);
      }
    });

    if (toDownload.length > 0) {
      setLoadingImages(true);
      await Promise.all(
        toDownload.map(async (img) => {
          try {
            const blob = await faceProfileApi.downloadFaceImage(houseId, memberId, img.imageId);
            const objectUrl = URL.createObjectURL(blob);
            faceImageBlobCache.set(img.imageId, objectUrl);
            newUrls[img.imageId] = objectUrl;
          } catch {
            // Keep placeholder if download fails
          }
        })
      );
      setLoadingImages(false);
    }

    setImageUrls(newUrls);
    return newUrls;
  }, [houseId]);

  const loadProfile = useCallback(async (options?: { silent?: boolean; force?: boolean }) => {
    if (!member || !houseId) return;
    const key = `${houseId}:${member.houseMemberId}`;
    const cached = faceProfileCache.get(key);

    if (!options?.force && cached && !options?.silent) {
      setProfile(cached.profile);
      setHasProfile(cached.hasProfile);
      setImageUrls({ ...cached.imageUrls });
      setLoading(false);
      setLoadingImages(false);
      if (Date.now() - cached.fetchedAt < 60_000) {
        return;
      }
    }

    if (!options?.silent && !cached) {
      setLoading(true);
    }
    setErrorMsg('');

    try {
      const data = await faceProfileApi.getFaceProfile(houseId, member.houseMemberId);
      setProfile(data);
      setHasProfile(true);
      const urls = await fetchImages(member.houseMemberId, data.images || []);

      faceProfileCache.set(key, {
        profile: data,
        hasProfile: true,
        imageUrls: urls,
        fetchedAt: Date.now(),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('FACE_PROFILE_NOT_FOUND') || msg.includes('Chưa có hồ sơ')) {
        setHasProfile(false);
        setProfile(null);
        setImageUrls({});
        faceProfileCache.set(key, {
          profile: null,
          hasProfile: false,
          imageUrls: {},
          fetchedAt: Date.now(),
        });
      } else {
        if (!options?.silent) {
          setErrorMsg(msg || (vi ? 'Không thể tải hồ sơ khuôn mặt.' : 'Could not load face profile.'));
        }
      }
    } finally {
      setLoading(false);
      setLoadingImages(false);
    }
  }, [houseId, member, fetchImages, vi]);

  useEffect(() => {
    if (!isOpen || !member || !houseId) return;

    const key = `${houseId}:${member.houseMemberId}`;
    const cached = faceProfileCache.get(key);

    setErrorMsg('');
    setSuccessMsg('');
    setSlots(Array(ENROLLMENT_SLOT_COUNT).fill(null));
    setSlotErrors(Array(ENROLLMENT_SLOT_COUNT).fill(''));
    setSlotPreviews((current) => {
      current.forEach((url) => { if (url) URL.revokeObjectURL(url); });
      return Array(ENROLLMENT_SLOT_COUNT).fill(null);
    });

    if (cached) {
      // INSTANT LOAD FROM CACHE: 0ms delay, no spinner!
      setProfile(cached.profile);
      setHasProfile(cached.hasProfile);
      setImageUrls({ ...cached.imageUrls });
      setLoading(false);
      setLoadingImages(false);

      // SWR: Only silently refresh if cache is older than 60s
      if (Date.now() - cached.fetchedAt > 60_000) {
        void loadProfile({ silent: true });
      }
    } else {
      // First time loading for this member: show loader
      setProfile(null);
      setImageUrls({});
      setLoading(true);
      void loadProfile({ silent: false });
    }
  }, [isOpen, member?.houseMemberId, houseId, loadProfile]);

  if (!isOpen || !member) return null;

  const handleCreateProfile = async () => {
    if (!canManage || !member) return;
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const created = await faceProfileApi.createFaceProfile(houseId, member.houseMemberId);
      setProfile(created);
      setHasProfile(true);
      setSuccessMsg(vi ? 'Đã khởi tạo hồ sơ khuôn mặt thành công.' : 'Face profile created successfully.');
      const key = `${houseId}:${member.houseMemberId}`;
      faceProfileCache.set(key, {
        profile: created,
        hasProfile: true,
        imageUrls: {},
        fetchedAt: Date.now(),
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : (vi ? 'Không thể tạo hồ sơ.' : 'Could not create profile.'));
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!profile || !canManage || !member) return;
    setTogglingStatus(true);
    setErrorMsg('');
    setSuccessMsg('');

    const targetStatus: FaceStatus = profile.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      const updated = await faceProfileApi.setFaceProfileStatus(houseId, member.houseMemberId, targetStatus);
      setProfile(updated);
      setSuccessMsg(
        targetStatus === 'ACTIVE'
          ? (vi ? 'Đã bật nhận diện khuôn mặt cho thành viên.' : 'Face recognition enabled.')
          : (vi ? 'Đã tạm dừng nhận diện khuôn mặt.' : 'Face recognition paused.')
      );
      const key = `${houseId}:${member.houseMemberId}`;
      const existing = faceProfileCache.get(key);
      if (existing) {
        existing.profile = updated;
        existing.fetchedAt = Date.now();
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : (vi ? 'Không thể cập nhật trạng thái.' : 'Failed to update status.'));
    } finally {
      setTogglingStatus(false);
    }
  };

  const handlePickSlot = async (index: number, list: FileList | null) => {
    const file = list?.[0];
    if (!file || !canManage) return;
    const problem = enrollmentFileError(file, vi);
    if (problem) {
      setSlotErrors((current) => current.map((item, i) => (i === index ? problem : item)));
      setErrorMsg(problem);
      return;
    }
    setUploading(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const resized = await resizeEnrollmentImage(file);
      const url = URL.createObjectURL(resized);
      setSlotPreviews((current) => {
        const next = [...current];
        if (next[index]) URL.revokeObjectURL(next[index]);
        next[index] = url;
        return next;
      });
      setSlots((current) => current.map((item, i) => (i === index ? resized : item)));
      setSlotErrors((current) => current.map((item, i) => (i === index ? '' : item)));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : (vi ? 'Không thu nhỏ được ảnh.' : 'Could not resize the photo.');
      setSlotErrors((current) => current.map((item, i) => (i === index ? message : item)));
      setErrorMsg(message);
    } finally {
      setUploading(false);
      const input = slotInputRefs.current[index];
      if (input) input.value = '';
    }
  };

  const handleEnroll = async () => {
    if (!canManage || !member || slots.some((file) => !file) || slotErrors.some(Boolean)) return;
    setUploading(true);
    setErrorMsg('');
    setSuccessMsg('');
    setSlotErrors(Array(ENROLLMENT_SLOT_COUNT).fill(''));
    try {
      if (!hasProfile) {
        const created = await faceProfileApi.createFaceProfile(houseId, member.houseMemberId);
        setProfile(created);
        setHasProfile(true);
      }
      const updated = await faceProfileApi.enrollFaceImages(
        houseId,
        member.houseMemberId,
        slots.filter((file): file is File => file !== null)
      );
      setProfile(updated);
      setSuccessMsg(vi
        ? (updated.status === 'ACTIVE'
          ? 'Đã lưu 5 ảnh và kích hoạt nhận diện. Robot sẽ dùng bộ ảnh này để nhận diện trực tiếp.'
          : 'Đã lưu 5 ảnh. Hãy kích hoạt nhận diện khi sẵn sàng.')
        : (updated.status === 'ACTIVE'
          ? 'Saved 5 photos and enabled recognition for realtime matching.'
          : 'Saved 5 photos. Enable recognition when ready.'));
      setSlots(Array(ENROLLMENT_SLOT_COUNT).fill(null));
      setSlotPreviews((current) => {
        current.forEach((url) => { if (url) URL.revokeObjectURL(url); });
        return Array(ENROLLMENT_SLOT_COUNT).fill(null);
      });
      await loadProfile({ silent: false, force: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : (vi ? 'Đăng ký khuôn mặt thất bại.' : 'Face registration failed.');
      const code = err instanceof Error ? (err as Error & { code?: string | null }).code : null;
      const tip = enrollmentErrorTip(code, vi);
      const display = tip ? `${message} — ${tip}` : message;
      setErrorMsg(display);
      const slot = enrollmentSlotFromMessage(message);
      if (slot) {
        setSlotErrors((current) => current.map((item, i) => (i === slot - 1 ? display : item)));
      }
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteImage = async (imageId: number) => {
    if (!canManage || !member) return;
    setDeletingImageId(imageId);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      await faceProfileApi.deleteFaceImage(houseId, member.houseMemberId, imageId);
      setSuccessMsg(vi ? 'Đã xóa ảnh khuôn mặt.' : 'Face image deleted.');
      const oldUrl = faceImageBlobCache.get(imageId);
      if (oldUrl) {
        try { URL.revokeObjectURL(oldUrl); } catch {}
        faceImageBlobCache.delete(imageId);
      }
      await loadProfile({ silent: false, force: true });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : (vi ? 'Không thể xóa ảnh.' : 'Could not delete image.'));
    } finally {
      setDeletingImageId(null);
    }
  };

  const getStatusBadge = (status?: FaceStatus) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {vi ? 'Đang hoạt động' : 'Active'}
          </span>
        );
      case 'INACTIVE':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
            {vi ? 'Đang tạm dừng' : 'Inactive'}
          </span>
        );
      case 'PENDING':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            {vi ? 'Chờ tải ảnh / Duyệt' : 'Pending Images'}
          </span>
        );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-xs transition-opacity"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="face-profile-title"
        className="relative flex w-full max-w-2xl flex-col max-h-[90vh] overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-slate-900/10"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4.5 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-500/10">
              <ScanFace className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="face-profile-title" className="text-base font-bold text-slate-900">
                  {vi ? 'Hồ sơ nhận diện khuôn mặt' : 'Face Recognition Profile'}
                </h2>
                {profile && getStatusBadge(profile.status)}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {vi ? 'Thành viên:' : 'Member:'}{' '}
                <span className="font-semibold text-slate-700">{member.displayName}</span>
                {isSelf && (
                  <span className="ml-2 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                    {vi ? 'Bạn' : 'You'}
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Feedback alerts */}
        <div className="px-6 pt-4">
          {profile?.enrollmentStatus === 'PENDING' && (
            <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{vi
                ? 'Bộ 5 ảnh mới đã được lưu an toàn và đang chờ AI xử lý lại. Bộ nhận diện hiện tại vẫn hoạt động.'
                : 'The new five-photo set is safely queued for AI retry. The current recognition set remains active.'}</span>
            </div>
          )}
          {profile?.enrollmentStatus === 'REJECTED' && (() => {
            const tip = enrollmentErrorTip(profile.enrollmentErrorCode, vi);
            return (
              <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  {vi
                    ? (tip ? `Bộ ảnh chờ xử lý không đạt yêu cầu — ${tip}` : 'Bộ ảnh chờ xử lý không đạt yêu cầu. Vui lòng chụp lại rõ nét và đủ ánh sáng.')
                    : `The queued photo set was rejected${profile.enrollmentErrorCode ? ` (${profile.enrollmentErrorCode})` : ''}.`}
                </span>
              </div>
            );
          })()}
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="flex-1">{errorMsg}</div>
              <button onClick={() => setErrorMsg('')} className="p-0.5 hover:opacity-75">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {successMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/90 p-3 text-xs text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="flex-1">{successMsg}</div>
              <button onClick={() => setSuccessMsg('')} className="p-0.5 hover:opacity-75">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
          {loading ? (
            <FaceProfileModalSkeleton ariaLabel={vi ? 'Đang kiểm tra hồ sơ khuôn mặt…' : 'Loading face profile…'} />
          ) : !hasProfile ? (
            /* Empty State: Profile Not Created Yet */
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-xs text-slate-400 ring-1 ring-slate-200/80 mb-3">
                <ScanFace className="h-7 w-7 text-indigo-500" />
              </div>
              <h3 className="text-sm font-bold text-slate-800">
                {vi ? 'Chưa khởi tạo hồ sơ khuôn mặt' : 'No Face Profile Created'}
              </h3>
              <p className="mt-1.5 max-w-sm text-xs leading-5 text-slate-500">
                {vi
                  ? 'Kích hoạt hồ sơ để lưu ảnh khuôn mặt mẫu giúp Robot Sentinel AI có thể nhận diện thành viên khi tuần tra nhà.'
                  : 'Create a profile to store sample face photos for Sentinel Robot AI recognition during patrols.'}
              </p>
              {canManage ? (
                <button
                  onClick={() => void handleCreateProfile()}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700"
                >
                  <ScanFace className="h-4 w-4" />
                  {vi ? 'Khởi tạo hồ sơ khuôn mặt' : 'Initialize Face Profile'}
                </button>
              ) : (
                <p className="mt-4 text-xs italic text-slate-400">
                  {vi
                    ? 'Chỉ Chủ nhà hoặc chính thành viên này mới có quyền khởi tạo hồ sơ.'
                    : 'Only the Home Owner or the member themselves can initialize this profile.'}
                </p>
              )}
            </div>
          ) : (
            /* Profile Exists */
            <>
              {/* Profile Status & Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    {vi ? 'Trạng thái nhận diện' : 'Recognition Status'}
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {profile?.status === 'ACTIVE'
                      ? vi
                        ? 'Robot sẽ nhận diện thành viên này và không kích hoạt cảnh báo đột nhập.'
                        : 'Robot recognizes this member and will not trigger intrusion alarms.'
                      : vi
                      ? 'Nhận diện tạm dừng hoặc cần tối thiểu 1 ảnh mẫu để kích hoạt.'
                      : 'Recognition paused or requires at least 1 sample image to activate.'}
                  </p>
                </div>

                {canManage && (
                  <button
                    onClick={() => void handleToggleStatus()}
                    disabled={togglingStatus}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold shadow-xs transition ${
                      profile?.status === 'ACTIVE'
                        ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100/70'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    } disabled:opacity-60`}
                  >
                    {togglingStatus ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <Power className="h-4 w-4" />
                    )}
                    {profile?.status === 'ACTIVE'
                      ? vi
                        ? 'Tạm dừng nhận diện'
                        : 'Pause recognition'
                      : vi
                      ? 'Kích hoạt nhận diện'
                      : 'Enable recognition'}
                  </button>
                )}
              </div>

              {/* Photos Gallery */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      {vi ? 'Ảnh khuôn mặt mẫu' : 'Sample Face Photos'}{' '}
                      <span className="text-blue-600 font-semibold normal-case">
                        ({profile?.images?.length || 0}/5)
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      {vi
                        ? 'Đăng ký đúng 5 ảnh JPG/PNG, mỗi ảnh dưới 5MB. Ảnh lớn được thu nhỏ trước khi gửi.'
                        : 'Register exactly 5 JPG/PNG photos, each under 5MB. Large photos are resized before upload.'}
                    </p>
                  </div>
                </div>

                {/* Grid */}
                {loadingImages ? (
                  <div className="flex items-center justify-center py-10 text-slate-400 gap-2">
                    <LoaderCircle className="h-5 w-5 animate-spin text-blue-500" />
                    <span className="text-xs">{vi ? 'Đang tải ảnh…' : 'Decrypting face photos…'}</span>
                  </div>
                ) : !profile?.images || profile.images.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 p-8 text-center bg-slate-50/40">
                    <ImagePlus className="h-8 w-8 text-slate-300 mb-2" />
                    <p className="text-xs font-medium text-slate-600">
                      {vi ? 'Chưa có ảnh khuôn mặt nào.' : 'No sample photos uploaded yet.'}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {vi
                        ? 'Chọn đủ 5 ô bên dưới. Hệ thống chỉ lưu khi cả bộ ảnh đạt yêu cầu.'
                        : 'Fill all 5 slots below. Nothing is saved until the whole set passes.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
                    {profile.images.map((img, idx) => {
                      const url = imageUrls[img.imageId];
                      const isDeleting = deletingImageId === img.imageId;
                      return (
                        <div
                          key={img.imageId}
                          className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-2xs"
                        >
                          <div className="relative aspect-square w-full overflow-hidden bg-slate-200">
                            {url ? (
                              <img
                                src={url}
                                alt={`Face sample #${idx + 1}`}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-slate-400">
                                <ScanFace className="h-8 w-8 opacity-40" />
                              </div>
                            )}

                            {/* Overlay actions */}
                            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-slate-900/40 opacity-0 backdrop-blur-2xs transition-opacity group-hover:opacity-100">
                              {url && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewImage(url)}
                                  className="rounded-lg bg-white/90 p-2 text-slate-700 shadow-md transition hover:bg-white"
                                  title={vi ? 'Xem ảnh' : 'Preview'}
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                              )}
                              {canManage && (
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => void handleDeleteImage(img.imageId)}
                                  className="rounded-lg bg-rose-600/90 p-2 text-white shadow-md transition hover:bg-rose-600 disabled:opacity-60"
                                  title={vi ? 'Xóa ảnh' : 'Delete photo'}
                                >
                                  {isDeleting ? (
                                    <LoaderCircle className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-4 w-4" />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between px-2.5 py-1.5 text-[10px] text-slate-500 bg-white border-t border-slate-100">
                            <span>{vi ? `Ảnh #${idx + 1}` : `#${idx + 1}`}</span>
                            {!vi && <span>{img.width}×{img.height}px</span>}
                            {!vi && <span>{Math.round(img.sizeBytes / 1024)} KB</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {canManage && (
                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {hints.map((hint, index) => {
                        const preview = slotPreviews[index];
                        const problem = slotErrors[index];
                        return (
                          <div key={hint + index} className="flex flex-col gap-1.5">
                            <button
                              type="button"
                              disabled={uploading}
                              onClick={() => slotInputRefs.current[index]?.click()}
                              className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-xl border bg-white text-center ${
                                problem ? 'border-rose-300' : preview ? 'border-emerald-300' : 'border-dashed border-slate-300'
                              }`}
                            >
                              {preview ? (
                                <img src={preview} alt={hint} className="h-full w-full object-cover" />
                              ) : (
                                <span className="px-1.5 text-[10px] font-medium leading-4 text-slate-500">
                                  <ImagePlus className="mx-auto mb-1 h-4 w-4 text-slate-400" />
                                  {vi ? `Ảnh ${index + 1}` : `Slot ${index + 1}`}
                                </span>
                              )}
                            </button>
                            <input
                              ref={(node) => { slotInputRefs.current[index] = node; }}
                              type="file"
                              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                              className="hidden"
                              onChange={(event) => void handlePickSlot(index, event.target.files)}
                            />
                            <p className="text-[10px] leading-4 text-slate-500">{hint}</p>
                            {problem && <p className="text-[10px] leading-4 text-rose-600">{problem}</p>}
                          </div>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      disabled={uploading || slots.some((file) => !file) || slotErrors.some(Boolean)}
                      onClick={() => void handleEnroll()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      {uploading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                      {vi ? `Lưu đăng ký (${slots.filter(Boolean).length}/5)` : `Save registration (${slots.filter(Boolean).length}/5)`}
                    </button>
                  </div>
                )}
              </div>

              {/* Note / Privacy info */}
              <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
                  <p className="text-[11px] leading-relaxed text-blue-900">
                    {vi
                      ? 'Ảnh khuôn mặt được mã hóa và bảo mật riêng tư theo tiêu chuẩn nhà thông minh. Dữ liệu chỉ dùng để robot phân biệt thành viên gia đình và người lạ.'
                      : 'Face photos are encrypted and stored securely according to smart home privacy standards. Used only to distinguish household members from strangers.'}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 px-6 py-4 bg-slate-50/50">
          <button
            onClick={() => void loadProfile({ silent: false, force: true })}
            disabled={loading}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {vi ? 'Làm mới' : 'Refresh'}
          </button>
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
          >
            {vi ? 'Đóng' : 'Close'}
          </button>
        </div>
      </div>

      {/* Lightbox Preview */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="presentation"
          onClick={() => setPreviewImage(null)}
        >
          <div className="relative max-h-[85vh] max-w-[85vw] overflow-hidden rounded-2xl shadow-2xl">
            <img src={previewImage} alt="Face preview" className="max-h-[85vh] max-w-[85vw] object-contain" />
            <button
              onClick={() => setPreviewImage(null)}
              className="absolute right-3 top-3 rounded-full bg-black/60 p-2 text-white hover:bg-black/80"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
