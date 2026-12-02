// Plain JS (like federation.js): vite.config.ts files import it, and Node cannot load .ts from a package.
import { federation } from '@module-federation/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { sharedDeps } from './federation.js';

// Repo root, where .env.<mode> lives (mode = APP_ENV).
const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

/** The Vite config of every UI module: a federation remote exposing `./module` on its own port. */
export function moduleViteConfig({ name, port }) {
  return defineConfig(({ mode, command }) => {
    const env = loadEnv(mode, ROOT, '');
    return {
      // Built modules are served from /modules/[name]/ on the hosted site.
      base: command === 'build' ? `/modules/${name}/` : '/',
      envDir: false, // only the shell reads .env files; avoids all servers restarting at once on edits
      plugins: [
        react(),
        federation({
          name,
          filename: 'remoteEntry.js',
          exposes: { './module': './src/module.tsx' },
          shared: sharedDeps,
          dts: false, // modules type against @app/module-sdk instead
        }),
      ],
      server: {
        port,
        strictPort: true,
        origin: `http://localhost:${port}`,
        proxy: { '/api': `http://localhost:${env.API_PORT ?? 8001}` },
      },
      build: { target: 'esnext' },
    };
  });
}
