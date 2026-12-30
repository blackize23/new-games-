/**
 * Dev server of the camera lab: the real game, own port and own dependency cache. The page also gets the running camera
 * director as `window.__cam`, so any shot can be asked for by name; the game itself carries no such door.
 */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const cameraDoor = {
  name: 'camera-door',
  enforce: 'post',
  transform(code, id) {
    const file = id.split('?')[0];
    // `window.__celebrate` picks the celebration, to film every one of them.
    if (file.endsWith('/src/engine/Actors.ts')) return { code: code.replace(/(\n\s*favourite\(\) \{)/, '$1 if (window.__celebrate) return window.__celebrate;'), map: null };
    if (!file.endsWith('/src/camera/index.ts')) return null;
    // `window.__free(frame, input)` replaces the running shot, to look around.
    return {
      code: code.replace('return new Director(', 'return window.__cam = new Director(').replace('SHOTS[this.active](', '(window.__free ?? SHOTS[this.active])('),
      map: null,
    };
  },
};

export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  cacheDir: 'node_modules/.vite-camera',
  plugins: [cameraDoor],
  server: { port: 5191, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { entries: ['index.html'] },
});
