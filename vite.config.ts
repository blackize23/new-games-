import { defineConfig } from 'vitest/config';
import { leanShaders } from './tools/vite/glsl.ts';
import { packModels } from './tools/vite/packModels.ts';

export default defineConfig({
  base: './',
  plugins: [leanShaders(), packModels(['footballer', 'footballer-lite', 'clips'])],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      input: { main: 'index.html', lab: 'lab.html' },
      output: {
        // The library changes far less often than the game: its own file stays in the browser cache between releases.
        codeSplitting: {
          groups: [
            // The controls of the camera are only for the workshop (`lab.html`): players never download them.
            { name: 'three', test: /node_modules[\\/]three[\\/](?!.*OrbitControls)/, priority: 2 },
            { name: 'game', test: /[\\/]src[\\/]/, minShareCount: 2, priority: 1 },
          ],
        },
      },
    },
  },
  server: { host: true, port: 5173 },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', /* heavy deterministic simulations */ testTimeout: 30_000 },
});
