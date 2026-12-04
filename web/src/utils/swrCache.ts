/**
 * Shared Stale-While-Revalidate (SWR) in-memory cache utility with:
 * - Bounded LRU storage & configurable staleness TTL
 * - In-flight request deduplication (safe for hover prefetch + concurrent renders)
 * - Generation guard so delete/clear during an in-flight request never resurrects stale data
 * - Automatic cleanup on `hsmibot:session-expired` (logout / auth reset)
 */

export interface SwrCacheEntry<V> {
  data: V;
  fetchedAt: number;
}

export interface SwrCacheLookup<V> extends SwrCacheEntry<V> {
  isStale: boolean;
}

export interface SwrCacheOptions {
  /** Duration in ms before a cached entry is considered stale and worth revalidating. Default: 30_000 ms. */
  ttlMs?: number;
  /** Maximum entries kept in memory (oldest entry evicted first). Default: 100. */
  maxEntries?: number;
}

export interface SwrCache<V> {
  get: (key: string) => SwrCacheLookup<V> | undefined;
  getValue: (key: string) => V | undefined;
  has: (key: string) => boolean;
  set: (key: string, data: V) => SwrCacheEntry<V>;
  delete: (key: string) => boolean;
  deleteByPrefix: (prefix: string) => void;
  clear: () => void;
  getOrFetch: (
    key: string,
    fetcher: () => Promise<V>,
    options?: { forceRefresh?: boolean },
  ) => Promise<V>;
}

const sessionResetCallbacks = new Set<() => void>();
let sessionListenerRegistered = false;

function ensureSessionResetListener(): void {
  if (sessionListenerRegistered || typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return;
  }
  sessionListenerRegistered = true;
  window.addEventListener('hsmibot:session-expired', () => {
    clearAllSwrCaches();
  });
}

/** Clears every registered shared SWR cache (called automatically on logout/session expiry). */
export function clearAllSwrCaches(): void {
  for (const reset of sessionResetCallbacks) {
    reset();
  }
}

export function createSwrCache<V>(options: SwrCacheOptions = {}): SwrCache<V> {
  const ttlMs = options.ttlMs ?? 30_000;
  const maxEntries = Math.max(1, options.maxEntries ?? 100);
  const store = new Map<string, SwrCacheEntry<V>>();
  const inFlight = new Map<string, Promise<V>>();
  const generations = new Map<string, number>();
  let globalGeneration = 0;

  ensureSessionResetListener();

  const bumpKeyGeneration = (key: string) => {
    generations.set(key, (generations.get(key) ?? 0) + 1);
  };

  const set = (key: string, data: V): SwrCacheEntry<V> => {
    if (store.has(key)) {
      store.delete(key);
    }
    const entry: SwrCacheEntry<V> = { data, fetchedAt: Date.now() };
    store.set(key, entry);
    while (store.size > maxEntries) {
      const oldestKey = store.keys().next().value;
      if (oldestKey === undefined) break;
      store.delete(oldestKey);
    }
    return entry;
  };

  const get = (key: string): SwrCacheLookup<V> | undefined => {
    const entry = store.get(key);
    if (!entry) return undefined;
    // Refresh LRU order on read.
    store.delete(key);
    store.set(key, entry);
    return {
      ...entry,
      isStale: Date.now() - entry.fetchedAt > ttlMs,
    };
  };

  const getValue = (key: string): V | undefined => get(key)?.data;

  const has = (key: string): boolean => store.has(key);

  const remove = (key: string): boolean => {
    bumpKeyGeneration(key);
    inFlight.delete(key);
    return store.delete(key);
  };

  const deleteByPrefix = (prefix: string): void => {
    for (const key of [...store.keys()]) {
      if (key.startsWith(prefix)) remove(key);
    }
    for (const key of [...inFlight.keys()]) {
      if (key.startsWith(prefix)) remove(key);
    }
  };

  const clear = (): void => {
    globalGeneration += 1;
    store.clear();
    inFlight.clear();
    generations.clear();
  };

  sessionResetCallbacks.add(clear);

  const getOrFetch = async (
    key: string,
    fetcher: () => Promise<V>,
    fetchOptions?: { forceRefresh?: boolean },
  ): Promise<V> => {
    const forceRefresh = fetchOptions?.forceRefresh ?? false;
    if (!forceRefresh) {
      const cached = get(key);
      if (cached && !cached.isStale) {
        return cached.data;
      }
      const existingPromise = inFlight.get(key);
      if (existingPromise) {
        return existingPromise;
      }
    }

    const startGlobalGen = globalGeneration;
    const startKeyGen = generations.get(key) ?? 0;

    const promise = (async () => {
      try {
        const result = await fetcher();
        if (startGlobalGen === globalGeneration && (generations.get(key) ?? 0) === startKeyGen) {
          set(key, result);
        }
        return result;
      } finally {
        if (inFlight.get(key) === promise) {
          inFlight.delete(key);
        }
      }
    })();

    inFlight.set(key, promise);
    return promise;
  };

  return {
    get,
    getValue,
    has,
    set,
    delete: remove,
    deleteByPrefix,
    clear,
    getOrFetch,
  };
}
