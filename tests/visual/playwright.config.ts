import { defineConfig } from '@playwright/test';

const PORT = 5392;

/** Picture tests: they look at real frames. Screenshots stay in `test-results/visual` for people to review. */
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  reporter: [['list']],
  outputDir: '../../test-results/visual-run',
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] },
  },
  webServer: { command: `node tools/capture/serve.mjs --port ${PORT}`, cwd: '../..', port: PORT, reuseExistingServer: false, timeout: 60_000 },
});
