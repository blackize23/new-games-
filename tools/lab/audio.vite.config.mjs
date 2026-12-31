/** Dev server of the audio lab: own port and own dependency cache, so it never shares state with other servers. */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  cacheDir: 'node_modules/.vite-audio',
  server: { port: 5197, strictPort: false, hmr: false, watch: null },
  optimizeDeps: { entries: ['tools/lab/audio.html'] },
});
