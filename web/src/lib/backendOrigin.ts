/** Same-origin by default so HTTPS portal talks to /api via nginx (never mixed-content HTTP). */
export const DEFAULT_BACKEND_ORIGIN = 'https://hsmibot.io.vn';

export function normalizeBackendOrigin(rawUrl: string): string {
  return rawUrl
    .trim()
    .replace(/\/swagger-ui\/index\.html.*$/i, '')
    .replace(/\/swagger-ui\.html.*$/i, '')
    .replace(/\/v3\/api-docs.*$/i, '')
    .replace(/\/api\/?$/i, '')
    .replace(/\/+$/, '');
}

export function configuredBackendOrigin(env: { VITE_API_BASE_URL?: string; VITE_API_URL?: string } = {}): string {
  return normalizeBackendOrigin(env.VITE_API_BASE_URL || env.VITE_API_URL || DEFAULT_BACKEND_ORIGIN);
}
