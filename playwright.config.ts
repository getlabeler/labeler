import { defineConfig } from '@playwright/test';

const basePort = Number(process.env.MOCK_BASE_PORT || 4100);

export default defineConfig({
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
