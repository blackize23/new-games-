/** Dev server of the character lab: own port and own dependency cache, so it never shares state with other servers. */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/** `M11_LAB_PORT` lets several checkouts run their labs at the same time. */
const port = Number(process.env.M11_LAB_PORT ?? 5182);

export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  cacheDir: `node_modules/.vite-characters-${port}`,
  server: { port, strictPort: true, hmr: false, watch: null, fs: { strict: false } },
  optimizeDeps: { entries: ['tools/lab/characters.html'] },
});
