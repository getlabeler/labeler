import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1, // Extensions must run with a dedicated single context
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'tests/playwright-report' }]],
  outputDir: 'tests/test-results',
  use: {
    trace: 'on-first-retry',
    headless: false, // Chrome extensions are only supported in headed/new-headless mode
  },
  webServer: {
    command: 'bun run tests/server/mock-server.ts',
    port: 4100,
    reuseExistingServer: !process.env.CI,
    timeout: 10000,
  },
});
