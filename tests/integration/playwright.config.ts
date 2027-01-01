import { defineConfig } from '@playwright/test';

/** Another port lets two runs live side by side: `M11_E2E_PORT=5399 npm run test:e2e`. */
const PORT = Number(process.env.M11_E2E_PORT ?? 5391);

/** End-to-end play tests. A private server keeps them independent from any open dev server. */
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 240_000,
  reporter: [['list']],
  outputDir: '../../test-results/integration',
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    viewport: { width: 960, height: 540 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] },
  },
  webServer: { command: `node tools/capture/serve.mjs --port ${PORT}${process.env.M11_E2E_BUILT ? ' --built' : ''}`, cwd: '../..', port: PORT, reuseExistingServer: false, timeout: 60_000 },
});
