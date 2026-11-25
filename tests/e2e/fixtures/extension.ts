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
  currentTab: CurrentTabHarness;
};

/**
 * TEST-ONLY "current tab" mechanism.
 *
 * In production the Current Tab View follows the active tab of the window that hosts
 * the side panel. Tests open the side panel as a normal tab (index.html), so the active
 * tab of its own window is the panel itself. To choose the "current tab":
 *
 * 1. `currentTab.openWindow(url)` opens the target page in a SEPARATE browser window.
 * 2. `currentTab.openSidePanel(windowId)` opens `index.html?currentTabWindow=<windowId>`.
 *    The `currentTabWindow` query parameter (src/services/current-tab.ts,
 *    `currentTabWindowFromSearch`) makes the view follow the active tab of that window
 *    instead of its own. Nothing else changes: the real chrome.tabs listeners run, so
 *    tab switches (`openTab`, `activate`) and SPA navigation in the target window update
 *    the view as they would in the real side panel.
 */
export type CurrentTabHarness = {
  openWindow: (url: string) => Promise<{ page: Page; windowId: number; tabId: number }>;
  openTab: (windowId: number, url: string) => Promise<{ page: Page; tabId: number }>;
  activate: (tabId: number) => Promise<void>;
  openSidePanel: (windowId?: number) => Promise<Page>;
};

export const test = base.extend<ExtensionTestFixtures>({
  context: async ({}, use) => {
    const pathToExtension = path.resolve(__dirname, '../../../build/chrome');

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

  currentTab: async ({ context, extensionId }, use) => {
    const panelUrl = `chrome-extension://${extensionId}/index.html`;
    let helper: Page | undefined;
    // An extension page that stays open to call chrome.windows / chrome.tabs.
    const api = async () => {
      if (!helper || helper.isClosed()) {
        helper = await context.newPage();
        await helper.goto(panelUrl);
      }
      return helper;
    };
    const waitForPage = async (url: string, create: () => Promise<number[]>) => {
      // Nothing else opens pages meanwhile, so the next page event is the new tab.
      const pagePromise = context.waitForEvent('page');
      const ids = await create();
      const page = await pagePromise;
      await page.waitForURL((u) => u.href.startsWith(url));
      await page.waitForLoadState('domcontentloaded');
      return { page, ids };
    };

    const harness: CurrentTabHarness = {
      openWindow: async (url) => {
        const h = await api();
        const { page, ids } = await waitForPage(url, () =>
          h.evaluate(
            (u) =>
              new Promise<number[]>((resolve) =>
                chrome.windows.create({ url: u, focused: false }, (w) => resolve([w!.id!, w!.tabs![0].id!]))
              ),
            url
          )
        );
        return { page, windowId: ids[0], tabId: ids[1] };
      },
      openTab: async (windowId, url) => {
        const h = await api();
        const { page, ids } = await waitForPage(url, () =>
          h.evaluate(
            ([w, u]) =>
              new Promise<number[]>((resolve) =>
                chrome.tabs.create({ windowId: w as number, url: u as string, active: true }, (t) => resolve([t.id!]))
              ),
            [windowId, url] as const
          )
        );
        return { page, tabId: ids[0] };
      },
      activate: async (tabId) => {
        const h = await api();
        await h.evaluate(
          (id) => new Promise<void>((resolve) => chrome.tabs.update(id, { active: true }, () => resolve())),
          tabId
        );
      },
      openSidePanel: async (windowId) => {
        const panel = await context.newPage();
        await panel.goto(windowId === undefined ? panelUrl : `${panelUrl}?currentTabWindow=${windowId}`);
        return panel;
      },
    };
    await use(harness);
  },
});

export const BASE_PORT = process.env.MOCK_BASE_PORT || '4100';

export { expect } from '@playwright/test';
