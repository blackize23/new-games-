import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: { main: 'index.html', lab: 'lab.html' },
    },
  },
  server: { host: true, port: 5173 },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', /* heavy deterministic simulations */ testTimeout: 30_000 },
});
