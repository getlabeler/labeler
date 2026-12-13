import { test, expect, BASE_PORT, LIBRARY_KEY, SCHEMA_VERSION } from './fixtures/extension';
import {
  chromium,
  type BrowserContext,
  type CDPSession,
  type Page,
  type TestInfo,
  type Worker,
} from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CHROME_EXT_PATH = path.resolve(__dirname, '../../build/chrome');

/**
 * Regression: the background worker re-ran `chrome.scripting.executeScript({ files: ["content.js"] })`
 * on every tab activation / update of a tab with a matching tab action, while the manifest already
 * injects content.js. Each run created a new TabIndicatorManager that captured the already-prefixed
 * title as its "original", so the prefix stacked ("[PROD] [PROD] ...").
 */

async function getServiceWorker(context: BrowserContext): Promise<Worker> {
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent('serviceworker');
  return sw;
}

async function activateTab(sw: Worker, page: Page): Promise<void> {
  const url = page.url();
  // Activate the tab through the extension API so chrome.tabs.onActivated fires
  // reliably in headless mode, then also bring the page to front.
  await sw.evaluate(async (targetUrl) => {
    const tabs = await chrome.tabs.query({});
    const tab = tabs.find((t) => t.url === targetUrl);
    if (tab?.id !== undefined) await chrome.tabs.update(tab.id, { active: true });
  }, url);
  await page.bringToFront();
}

/**
 * Launches a clean Chromium context with NO extension loaded yet, so tests can open tabs
 * before install and then install or reload the unpacked extension in place via CDP
 * (`Extensions.loadUnpacked`, preserving `chrome.storage.local` on reload).
 */
async function launchPreInstallContext(
  channel: 'chromium' | 'msedge',
  testInfo: TestInfo
): Promise<{
  context: BrowserContext;
  browserCdp: CDPSession;
  cleanup: () => Promise<void>;
}> {
  const userDataDir = path.resolve(
    '/tmp',
    `labeler-preinstall-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  let context: BrowserContext;
  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      channel,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: [
        '--headless=new',
        '--no-sandbox',
        '--enable-unsafe-extension-debugging',
        '--host-resolver-rules=MAP *.test 127.0.0.1, MAP *.internal 127.0.0.1, MAP *.local 127.0.0.1',
        ...(channel === 'msedge' ? ['--disable-features=msSmartScreenProtection'] : []),
      ],
    });
  } catch (error) {
    fs.rmSync(userDataDir, { recursive: true, force: true });
    if (channel === 'msedge' && /msedge|distribution|executable/i.test(String(error))) {
      testInfo.skip(true, 'Microsoft Edge is not installed');
    }
    throw error;
  }

  let browserCdp: CDPSession;
  try {
    browserCdp = await context.browser()!.newBrowserCDPSession();
  } catch (error) {
    await context.close().catch(() => {});
    fs.rmSync(userDataDir, { recursive: true, force: true });
    throw error;
  }

  return {
    context,
    browserCdp,
    cleanup: async () => {
      try {
        await context.close();
      } finally {
        await new Promise((r) => setTimeout(r, 200));
        fs.rmSync(userDataDir, { recursive: true, force: true });
      }
    },
  };
}

async function loadOrReloadExtension(
  context: BrowserContext,
  browserCdp: CDPSession,
  previousSw?: Worker
): Promise<{ extensionId: string; sw: Worker }> {
  const swPromise = context.waitForEvent('serviceworker', {
    predicate: (w) => w !== previousSw,
    timeout: 10000,
  });
  let id: string;
  try {
    ({ id } = (await browserCdp.send('Extensions.loadUnpacked', {
      path: CHROME_EXT_PATH,
    })) as { id: string });
  } catch (error) {
    swPromise.catch(() => undefined);
    throw error;
  }
  const sw =
    context.serviceWorkers().find((w) => w !== previousSw) ?? (await swPromise);
  return { extensionId: id, sw };
}

async function seedViaExtensionPage(
  context: BrowserContext,
  extensionId: string,
  configs: unknown[]
): Promise<void> {
  const helper = await context.newPage();
  await helper.goto(`chrome-extension://${extensionId}/index.html`);
  await helper.evaluate(
    async ({ libraryKey, schemaVersion, data }) => {
      await chrome.storage.local.set({ [libraryKey]: { schemaVersion, configurations: data } });
      await chrome.runtime.sendMessage({ type: 'labeler:publish-configurations' });
    },
    { libraryKey: LIBRARY_KEY, schemaVersion: SCHEMA_VERSION, data: configs }
  );
  await helper.close();
}

test.describe('Content script re-injection', () => {
  test('tab title prefix is applied once after repeated tab activation', async ({
    page,
    context,
    extensionId,
    seedConfigurations,
  }) => {
    expect(extensionId).toBeTruthy();
    await seedConfigurations([
      {
        id: 'config-reinject',
        name: 'Reinject Guard',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
        extractions: [],
        transformations: [],
        actions: [
          { type: 'browser-tab', mode: 'prefix', text: '[PROD]' },
          { type: 'banner', position: 'top', color: '#FF0000', text: 'PRODUCTION' },
        ],
      },
    ]);

    const sw = await getServiceWorker(context);

    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=production`);
    // Initial load: onUpdated(status complete) already triggers a background executeScript.
    await expect.soft(page).toHaveTitle('[PROD] Acme Console - Vanilla MPA');
    await expect.soft(page.locator('[data-testid="labeler-indicator-root"]')).toHaveCount(1);

    const other = await context.newPage();
    await other.goto('about:blank');

    for (let i = 0; i < 3; i++) {
      await activateTab(sw, other);
      await other.waitForTimeout(150);
      await activateTab(sw, page);
      // Give the background worker time to run syncTab and any injected script to settle.
      await page.waitForTimeout(600);
    }

    const title = await page.title();
    console.log(`[content-reinject] title after activations: ${JSON.stringify(title)}`);
    expect(title.match(/\[PROD\]/g)?.length ?? 0).toBe(1);
    await expect(page).toHaveTitle('[PROD] Acme Console - Vanilla MPA');
    await expect(page.locator('[data-testid="labeler-indicator-root"]')).toHaveCount(1);
    await expect(
      page.locator('[data-testid="labeler-indicator-root"] [data-testid="indicator-banner-top"]')
    ).toHaveCount(1);

    await other.close();
  });

  test('banner-only config injects into a tab that was open before install without reloading the tab', async ({
    browserTarget,
  }, testInfo) => {
    test.skip(browserTarget === 'firefox', 'Uses Chromium CDP Extensions.loadUnpacked');
    const { context, browserCdp, cleanup } = await launchPreInstallContext(
      browserTarget === 'msedge' ? 'msedge' : 'chromium',
      testInfo
    );
    try {
      // 1. Open the target page BEFORE Labeler is installed.
      const page = context.pages()[0] || (await context.newPage());
      await page.goto(`http://app.labeler.test:${BASE_PORT}/`);
      await expect(page.locator('[data-testid="indicator-banner-top"]')).toHaveCount(0);

      // 2. Install Labeler while the tab stays open. Do not reload the tab.
      const { extensionId } = await loadOrReloadExtension(context, browserCdp);

      // 3. Configure a banner-only rule (no browser-tab action).
      await seedViaExtensionPage(context, extensionId, [
        {
          id: 'config-reinject-banner-only',
          name: 'Banner Only Open Tab',
          enabled: true,
          triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
          extractions: [],
          transformations: [],
          actions: [
            { type: 'banner', position: 'top', color: '#B71C1C', text: 'PRODUCTION' },
          ],
        },
      ]);

      // 4. Without reloading the page, the banner must appear in the already-open tab.
      const banner = page.locator(
        '[data-testid="labeler-indicator-root"] [data-testid="indicator-banner-top"]'
      );
      await expect(banner).toHaveCount(1, { timeout: 5000 });
      await expect(banner).toContainText('PRODUCTION');
    } finally {
      await cleanup();
    }
  });

  test('extension reload with active push-content banner and tab title does not stack prefix or double page shift', async ({
    browserTarget,
  }, testInfo) => {
    test.skip(browserTarget === 'firefox', 'Uses Chromium CDP Extensions.loadUnpacked');
    const { context, browserCdp, cleanup } = await launchPreInstallContext(
      browserTarget === 'msedge' ? 'msedge' : 'chromium',
      testInfo
    );
    try {
      const { extensionId, sw: sw1 } = await loadOrReloadExtension(context, browserCdp);
      await seedViaExtensionPage(context, extensionId, [
        {
          id: 'config-reload-active',
          name: 'Reload Active',
          enabled: true,
          triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
          extractions: [],
          transformations: [],
          actions: [
            { type: 'browser-tab', mode: 'prefix', text: '[PROD]' },
            {
              type: 'banner',
              position: 'top',
              positionMode: 'push-content',
              color: '#B71C1C',
              text: 'BEFORE RELOAD',
            },
          ],
        },
      ]);

      const page = context.pages()[0] || (await context.newPage());
      await page.goto(`http://app.labeler.test:${BASE_PORT}/`);
      await expect(page).toHaveTitle('[PROD] Acme Console - Vanilla MPA');
      const banner = page.locator(
        '[data-testid="labeler-indicator-root"] [data-testid="indicator-banner-top"]'
      );
      await expect(banner).toHaveCount(1);
      await expect(banner).toContainText('BEFORE RELOAD');

      const paddingBefore = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.body).paddingTop)
      );
      expect(paddingBefore).toBeGreaterThan(0);

      // Reload the extension in place while the tab stays open (preserves chrome.storage.local).
      const { sw: sw2 } = await loadOrReloadExtension(context, browserCdp, sw1);

      // Verify onInstalled / startup sync ALREADY re-injected a live content script into the
      // open tab BEFORE any storage change or tab activation occurs.
      await expect
        .poll(
          async () =>
            sw2.evaluate(async () => {
              const tabs = await chrome.tabs.query({});
              const target = tabs.find((t) => t.url?.includes('app.labeler.test'));
              if (!target?.id) return null;
              try {
                const res = (await chrome.tabs.sendMessage(target.id, {
                  type: 'labeler/tab-context-request',
                  requestId: 1,
                  draft: {
                    triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
                    extractions: [],
                    transformations: [],
                  },
                })) as { state?: string } | undefined;
                return res?.state ?? null;
              } catch {
                return null;
              }
            }),
          { timeout: 5000 }
        )
        .toBe('ready');

      // Title and page shift must already be clean right after reload.
      await expect(page).toHaveTitle('[PROD] Acme Console - Vanilla MPA');
      await expect(page.locator('[data-testid="labeler-indicator-root"]')).toHaveCount(1);
      await expect(banner).toHaveCount(1);
      const paddingAfterReload = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.body).paddingTop)
      );
      expect(Math.abs(paddingAfterReload - paddingBefore)).toBeLessThanOrEqual(2);

      // Now update the banner text and confirm the re-injected content script updates live.
      await seedViaExtensionPage(context, extensionId, [
        {
          id: 'config-reload-active',
          name: 'Reload Active',
          enabled: true,
          triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
          extractions: [],
          transformations: [],
          actions: [
            { type: 'browser-tab', mode: 'prefix', text: '[PROD]' },
            {
              type: 'banner',
              position: 'top',
              positionMode: 'push-content',
              color: '#B71C1C',
              text: 'AFTER RELOAD',
            },
          ],
        },
      ]);

      await expect(banner).toContainText('AFTER RELOAD', { timeout: 5000 });
      await expect(page).toHaveTitle('[PROD] Acme Console - Vanilla MPA');
      await expect(page.locator('[data-testid="labeler-indicator-root"]')).toHaveCount(1);
      await expect(banner).toHaveCount(1);

      const paddingAfterUpdate = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.body).paddingTop)
      );
      expect(Math.abs(paddingAfterUpdate - paddingBefore)).toBeLessThanOrEqual(2);
    } finally {
      await cleanup();
    }
  });
});
