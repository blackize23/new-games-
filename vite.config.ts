import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      input: { main: 'index.html', lab: 'lab.html' },
      output: {
        // The library changes far less often than the game: its own file stays in the browser cache between releases.
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 2 },
            { name: 'game', test: /[\\/]src[\\/]/, minShareCount: 2, priority: 1 },
          ],
        },
      },
    },
  },
  server: { host: true, port: 5173 },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', /* heavy deterministic simulations */ testTimeout: 30_000 },
});
