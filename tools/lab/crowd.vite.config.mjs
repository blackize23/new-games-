/** Dev server of the crowd lab: own port and own dependency cache, so it never shares state with other servers. */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  cacheDir: 'node_modules/.vite-crowd',
  server: { port: 5185, strictPort: true, host: '127.0.0.1', hmr: false, watch: null },
  optimizeDeps: { entries: ['index.html', 'tools/lab/crowd.html'] },
});
