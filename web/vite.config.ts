import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import { deploymentHealth } from './deploy/buildHealth';
import { themeColors } from './deploy/themeColors';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawApiUrl = (env.VITE_API_URL || 'http://103.162.30.161:8080').trim();
  const apiTarget = rawApiUrl
    .replace(/\/swagger-ui\/index\.html.*$/i, '')
    .replace(/\/swagger-ui\.html.*$/i, '')
    .replace(/\/v3\/api-docs.*$/i, '')
    .replace(/\/api\/?$/i, '')
    .replace(/\/+$/, '');

  return {
    plugins: [react(), tailwindcss(), deploymentHealth(env, process.env.HSMIBOT_BUILD_REVISION)],
    css: { postcss: { plugins: [themeColors()] } },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
        'react': path.resolve(__dirname, 'node_modules/react'),
        'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
        'react/jsx-runtime': path.resolve(__dirname, 'node_modules/react/jsx-runtime'),
        'lucide-react': path.resolve(__dirname, 'node_modules/lucide-react'),
        '@stomp/stompjs': path.resolve(__dirname, 'node_modules/@stomp/stompjs/esm6/index.js'),
      },
      dedupe: ['react', 'react-dom', 'lucide-react'],
    },
    optimizeDeps: {
      include: ['@stomp/stompjs', 'three', '@react-three/fiber'],
    },
    server: {
      fs: {
        allow: ['..'],
      },
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          secure: false,
        },
        '^/ws/robots/[1-9][0-9]*/vision$': {
          target: env.VISION_DEV_URL || apiTarget,
          ws: true,
          changeOrigin: true,
        },
        '/ws': {
          target: apiTarget,
          ws: true,
          changeOrigin: true,
          secure: false,
        },
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      port: 3000,
      host: '0.0.0.0',
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          secure: false,
        },
      },
    },
  };
});
