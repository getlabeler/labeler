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
  // One project per browser. `bun run test:e2e` runs only chromium.
  // chromium and msedge run the full suite. Firefox runs only the specs that use the
  // browser-neutral helpers (Playwright cannot drive moz-extension pages).
  // `bun run test:e2e:all` (or `bun run test:e2e:docker`) is the full regression.
  projects: [
    { name: 'chromium', use: { browserTarget: 'chromium' } },
    { name: 'msedge', use: { browserTarget: 'msedge' } },
    { name: 'firefox', testMatch: /(cross-browser-smoke|host-access|cookie-extraction|mock-cloud-console|meta-extraction|site-x)\.spec\.ts/, use: { browserTarget: 'firefox' } },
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
