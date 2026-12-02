import { sharedDeps } from '@app/module-sdk/federation';
import { federation } from '@module-federation/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { homeScreen } from './pwa';

// Env comes from the repo root's .env.<mode> (mode = APP_ENV); only APP_ID / APP_ENV reach the browser.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '../..', '');
  return {
    envDir: '../..',
    // Only these reach the browser: names and the public Cognito ids (no secrets).
    envPrefix: ['VITE_', 'APP_ID', 'APP_ENV', 'COGNITO_', 'NAV_HIDDEN_MODULES'],
    // Remotes are registered at runtime from public/modules.manifest.json.
    plugins: [
      react(),
      federation({ name: 'shell', remotes: {}, shared: sharedDeps, dts: false }),
      homeScreen(env.APP_ID || 'example-strategy-app'),
    ],
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': `http://localhost:${env.API_PORT ?? 8001}` },
    },
    build: { target: 'esnext' },
  };
});
