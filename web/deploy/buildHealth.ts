import type { Plugin } from 'vite';
import { configuredBackendOrigin } from '../src/lib/backendOrigin';

export function deploymentHealth(env: Record<string, string>, revision = 'unknown'): Plugin {
  const apiBaseUrl = configuredBackendOrigin(env);
  // Deploy builds must use an absolute Backend URL: production Nginx has no /api proxy.
  // Never echo configuration values in an error (a malformed URL could contain credentials).
  if (revision !== 'unknown') {
    let url: URL;
    try { url = new URL(apiBaseUrl); } catch { throw new Error('FE_BUILD=FAIL API_CONFIG_INVALID'); }
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash ||
        ['localhost', '0.0.0.0', '[::]', '[::1]'].includes(host) || host.startsWith('127.') ||
        /\.(localhost|test|invalid|example)$/.test(host)) {
      throw new Error('FE_BUILD=FAIL API_CONFIG_INVALID');
    }
  }
  return {
    name: 'deployment-health',
    apply: 'build',
    generateBundle() {
      // Only public browser configuration, never the complete Vite/process environment.
      this.emitFile({ type: 'asset', fileName: 'deploy-health.json', source: JSON.stringify({ revision, apiBaseUrl }) });
    },
  };
}
