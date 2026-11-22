/* eslint-disable */
import { test as base, chromium, type BrowserContext, type Page } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type ExtensionTestFixtures = {
  context: BrowserContext;
  extensionId: string;
  page: Page;
  seedConfigurations: (configs: unknown[]) => Promise<void>;
};

export const test = base.extend<ExtensionTestFixtures>({
  context: async ({}, use) => {
    const pathToExtension = path.resolve(__dirname, '../../../build');

    if (!fs.existsSync(pathToExtension)) {
      throw new Error(
        `Extension build directory not found at ${pathToExtension}. Run 'bun run build' first.`
      );
    }

    const userDataDir = path.resolve('/tmp', 'labeler-user-data-' + Date.now() + '-' + Math.random().toString(36).substring(7));

    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      args: [
        '--headless=new',
        `--disable-extensions-except=${pathToExtension}`,
        `--load-extension=${pathToExtension}`,
        '--no-sandbox',
        '--remote-debugging-port=0',
        '--host-resolver-rules=MAP *.test 127.0.0.1, MAP *.internal 127.0.0.1, MAP *.local 127.0.0.1',
      ],
    });

    await use(context);
    await context.close();
    await new Promise((resolve) => setTimeout(resolve, 200));
    fs.rmSync(userDataDir, { recursive: true, force: true });
  },

  extensionId: async ({ context }, use) => {
    // For MV3 background service workers
    let background = context.serviceWorkers()[0];
    if (!background) {
      const startTime = Date.now();
      while (!background && Date.now() - startTime < 5000) {
        background = context.serviceWorkers()[0];
        if (background) break;
        await Promise.race([
          context.waitForEvent('serviceworker', { timeout: 200 }).catch(() => undefined),
          new Promise((resolve) => setTimeout(resolve, 100)),
        ]);
        background = context.serviceWorkers()[0];
      }
    }

    if (!background) {
      throw new Error('Service worker failed to initialize within 5s');
    }

    const extensionId = background.url().split('/')[2];
    await use(extensionId);
  },

  page: async ({ context }, use) => {
    const page = context.pages()[0] || (await context.newPage());
    await use(page);
  },

  seedConfigurations: async ({ context, extensionId }, use) => {
    const seeder = async (configs: unknown[]) => {
      // Seed configurations into chrome.storage.local via background page or extension page
      const page = await context.newPage();
      await page.goto(`chrome-extension://${extensionId}/index.html`);
      await page.evaluate((data) => {
        return new Promise<void>((resolve) => {
          chrome.storage.local.set({ configurations: data }, () => resolve());
        });
      }, configs);
      await page.close();
    };
    await use(seeder);
  },
});

export const BASE_PORT = process.env.MOCK_BASE_PORT || '4100';

export { expect } from '@playwright/test';
