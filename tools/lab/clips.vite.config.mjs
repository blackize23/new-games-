/** Dev server of the animation lab: own port and own dependency cache, so it never shares state with other servers. */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  cacheDir: 'node_modules/.vite-clips',
  server: { port: 5183, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { entries: ['tools/lab/clips.html'] },
});
