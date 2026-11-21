import { useEffect, useRef, useState } from 'react';
import { liveRecognitionApi } from '../../../services/liveRecognitionApi';

export type EvidenceBlobState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; url: string }
  | { status: 'error'; message: string }
  | { status: 'forbidden' };

const MAX_CONCURRENT = 2;

/** Auth-fetch evidence JPEGs with a small concurrency cap and in-memory object-URL cache. */
export function useEvidenceBlobs(
  houseId: number | null,
  eventIds: number[],
): Record<number, EvidenceBlobState> {
  const [states, setStates] = useState<Record<number, EvidenceBlobState>>({});
  const urlsRef = useRef(new Map<number, string>());
  const inflightRef = useRef(new Set<number>());
  const queueRef = useRef<number[]>([]);
  const activeRef = useRef(0);
  const abortedRef = useRef(false);
  const controllersRef = useRef(new Map<number, AbortController>());

  useEffect(() => {
    abortedRef.current = false;
    return () => {
      abortedRef.current = true;
      controllersRef.current.forEach(c => c.abort());
      controllersRef.current.clear();
      urlsRef.current.forEach(url => URL.revokeObjectURL(url));
      urlsRef.current.clear();
    };
  }, [houseId]);

  useEffect(() => {
    if (!houseId) {
      setStates({});
      return;
    }

    const wanted = new Set(eventIds.filter(id => Number.isFinite(id) && id > 0));

    // Drop cached URLs that are no longer in the visible set.
    for (const [id, url] of [...urlsRef.current.entries()]) {
      if (!wanted.has(id)) {
        URL.revokeObjectURL(url);
        urlsRef.current.delete(id);
        controllersRef.current.get(id)?.abort();
        controllersRef.current.delete(id);
        inflightRef.current.delete(id);
      }
    }
    queueRef.current = queueRef.current.filter(id => wanted.has(id));

    setStates(prev => {
      const next: Record<number, EvidenceBlobState> = {};
      for (const id of wanted) {
        if (urlsRef.current.has(id)) next[id] = { status: 'ready', url: urlsRef.current.get(id)! };
        else if (prev[id]?.status === 'error' || prev[id]?.status === 'forbidden') next[id] = prev[id];
        else if (prev[id]?.status === 'loading' || inflightRef.current.has(id)) next[id] = { status: 'loading' };
        else next[id] = { status: 'idle' };
      }
      return next;
    });

    for (const id of wanted) {
      if (urlsRef.current.has(id)) continue;
      if (inflightRef.current.has(id)) continue;
      if (queueRef.current.includes(id)) continue;
      queueRef.current.push(id);
    }

    const pump = () => {
      if (abortedRef.current || !houseId) return;
      while (activeRef.current < MAX_CONCURRENT && queueRef.current.length > 0) {
        const id = queueRef.current.shift()!;
        if (urlsRef.current.has(id) || inflightRef.current.has(id)) continue;
        inflightRef.current.add(id);
        activeRef.current += 1;
        setStates(prev => ({ ...prev, [id]: { status: 'loading' } }));

        const controller = new AbortController();
        controllersRef.current.set(id, controller);
        liveRecognitionApi.fetchEvidenceBlob(houseId, id, controller.signal)
          .then(blob => {
            if (abortedRef.current) return;
            const url = URL.createObjectURL(blob);
            const previous = urlsRef.current.get(id);
            if (previous) URL.revokeObjectURL(previous);
            urlsRef.current.set(id, url);
            setStates(prev => ({ ...prev, [id]: { status: 'ready', url } }));
          })
          .catch((err: unknown) => {
            if (abortedRef.current || controller.signal.aborted) return;
            const message = err instanceof Error ? err.message : 'Evidence download failed';
            const forbidden = /403|FORBIDDEN|HOUSE_ACCESS|HOUSE_POLICY|UNAUTHORIZED/i.test(message);
            setStates(prev => ({
              ...prev,
              [id]: forbidden
                ? { status: 'forbidden' }
                : { status: 'error', message },
            }));
          })
          .finally(() => {
            inflightRef.current.delete(id);
            controllersRef.current.delete(id);
            activeRef.current = Math.max(0, activeRef.current - 1);
            pump();
          });
      }
    };

    pump();
  }, [houseId, eventIds.join(',')]);

  return states;
}
