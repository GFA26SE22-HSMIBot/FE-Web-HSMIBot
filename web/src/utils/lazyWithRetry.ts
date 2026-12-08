/**
 * Retries a failed dynamic ES module import a few times with short backoff so
 * transient Vite HMR/network glitches or edge cutover blips recover silently.
 */
export async function retryDynamicImport<T>(
  loader: () => Promise<T>,
  retries = 2,
  baseDelayMs = 350
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await loader();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, baseDelayMs * (attempt + 1)));
      }
    }
  }
  throw lastError;
}
