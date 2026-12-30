/** Dev server of the effects lab: the real game on its own port and dependency cache. */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/** `M11_MARKER=1` tries the landing marker this department asks for, without touching the files of others. */
const markerTrial = {
  name: 'marker-trial',
  enforce: 'pre',
  transform(code, id) {
    if (!process.env.M11_MARKER) return null;
    if (id.endsWith('/src/gameplay/tuning.ts')) return { code: code.replace(/landingRadius: \[[\d., ]+\]/, 'landingRadius: [0.8, 0.24]'), map: null };
    if (!id.endsWith('/src/engine/markers/LandingMarker.ts')) return null;
    return { map: null, code: code
      .replace('uWidth: { value: 1 } }', 'uWidth: { value: 1 }, uTight: { value: 0 } }')
      .replace("'uniform float uAlpha, uSpin, uWidth;'", "'uniform float uAlpha, uSpin, uWidth, uTight;'")
      .replace('float w = 0.05 * uWidth;', 'float w = 0.034 * uWidth;')
      .replace('seg - 0.40', 'seg - mix(0.2, 0.42, uTight)')
      .replace('float d = min(ring, min(inner, blade));', 'float d = min(ring, mix(1.0, min(inner, blade), step(0.35, uTight)));')
      .replace('* 0.10 + 0.06 * ink(r - 1.0);', '* 0.10 * uTight;')
      .replace('* 0.28;', '* 0.28 * uTight;')
      .replace('u.uAlpha!.value = this.alpha;', 'const tight = Math.min(1, Math.max(0, (0.75 - this.radius) / 0.4)); u.uTight!.value = tight; u.uAlpha!.value = this.alpha * (0.55 + 0.45 * tight);') };
  },
};

export default defineConfig({
  plugins: [markerTrial],
  root: fileURLToPath(new URL('../..', import.meta.url)),
  cacheDir: 'node_modules/.vite-effects',
  server: { port: 5193, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { entries: ['index.html'] },
});
