import { defineConfig } from '@playwright/test';
import type { ExtensionTestOptions } from './tests/e2e/fixtures/extension';

const basePort = Number(process.env.MOCK_BASE_PORT || 4100);

export default defineConfig<ExtensionTestOptions>({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  workers: 1, // Extensions must run with a dedicated single context
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'tests/playwright-report' }]],
  outputDir: 'tests/test-results',
  use: {
    trace: 'on-first-retry',
    headless: false, // Chrome extensions are only supported in headed/new-headless mode
  },
  // One project per browser. `bun run test:e2e` runs only chromium (the full suite).
  // msedge runs the cross-browser smoke spec; firefox also runs the host-access spec.
  projects: [
    { name: 'chromium', use: { browserTarget: 'chromium' } },
    { name: 'msedge', testMatch: 'cross-browser-smoke.spec.ts', use: { browserTarget: 'msedge' } },
    { name: 'firefox', testMatch: /(cross-browser-smoke|host-access)\.spec\.ts/, use: { browserTarget: 'firefox' } },
  ],
  webServer: {
    command: 'bun run tests/server/mock-server.ts',
    port: basePort,
    env: {
      MOCK_BASE_PORT: String(basePort),
    },
    reuseExistingServer: !process.env.CI,
    timeout: 10000,
  },
});
