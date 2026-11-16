import React, { useEffect, useState } from 'react';
import { liveRecognitionApi } from '../../../services/liveRecognitionApi';
import { LiveRecognitionLabel } from '../hooks/useLiveRecognition';

const tone: Record<string, string> = {
  KNOWN: 'bg-emerald-600/90 border-emerald-400/40 text-white',
  VISITOR: 'bg-sky-600/90 border-sky-300/40 text-white',
  UNKNOWN: 'bg-rose-600/90 border-rose-300/40 text-white',
  UNVERIFIED: 'bg-amber-600/90 border-amber-300/40 text-white',
};

/** Camera overlay label from continuous recognition. Never shows embeddings. */
export const RecognitionOverlay: React.FC<{
  houseId: number | null;
  label: LiveRecognitionLabel | null;
  vi?: boolean;
}> = ({ houseId, label, vi }) => {
  const [evidenceUrl, setEvidenceUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!houseId || !label?.eventId || !label.hasEvidence) {
      setEvidenceUrl(null);
      return;
    }
    let revoked = false;
    let objectUrl: string | null = null;
    liveRecognitionApi.fetchEvidenceBlob(houseId, label.eventId)
      .then(blob => {
        if (revoked) return;
        objectUrl = URL.createObjectURL(blob);
        setEvidenceUrl(objectUrl);
      })
      .catch(() => {
        if (!revoked) setEvidenceUrl(null);
      });
    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [houseId, label?.eventId, label?.hasEvidence]);

  if (!label) return null;
  const cls = tone[label.status] || tone.UNVERIFIED;

  return (
    <div className="absolute bottom-16 left-4 z-40 flex max-w-[min(100%,20rem)] flex-col gap-2 pointer-events-none">
      <div className={`rounded-xl border px-3 py-2 text-xs font-bold shadow-lg backdrop-blur-md ${cls}`}>
        <div className="uppercase tracking-wide text-[10px] opacity-80">{label.status}</div>
        <div className="text-sm font-black">
          {label.status === 'KNOWN' || label.status === 'VISITOR'
            ? label.displayName
            : label.status === 'UNKNOWN'
              ? (vi ? 'Người lạ' : 'Unknown person')
              : (vi ? 'Chưa xác minh' : 'Unverified')}
        </div>
      </div>
      {evidenceUrl && (
        <img
          src={evidenceUrl}
          alt={vi ? 'Ảnh chứng cứ nhận diện' : 'Recognition evidence'}
          className="h-20 w-28 rounded-lg border border-white/20 object-cover shadow-md"
        />
      )}
    </div>
  );
};
