import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'fs';
import { renderServiceWorker } from './sw/render.mjs';

const { version } = JSON.parse(readFileSync('./package.json', 'utf-8'));

export default defineConfig({
  plugins: [
    react(),
    {
      // Emits /sw.js with the list of this build's files (see sw/sw.template.js).
      name: 'techibase-service-worker',
      apply: 'build',
      generateBundle(_options, bundle) {
        const source = renderServiceWorker(readFileSync('./sw/sw.template.js', 'utf-8'), { version, files: Object.keys(bundle) });
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
  ],
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  server: {
    proxy: {
      '/api': {
        // Where `npm run dev` forwards API calls. Defaults to a locally running
        // backend (see scripts/dev-local.sh); set VITE_PROXY_TARGET to point
        // elsewhere, e.g. http://backend:3001 inside a Docker network.
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
