import { test, expect, BASE_PORT } from './fixtures/extension';
import type { BrowserContext, Page, Worker } from '@playwright/test';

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
        isActive: true,
        triggers: [{ type: 'domain', pattern: 'app.labeler.test', matchType: 'exact' }],
        extractions: [],
        transformations: [],
        actions: [
          { type: 'tab_title', mode: 'prefix', text: '[PROD]' },
          { type: 'banner', position: 'top', color: '#FF0000', content: 'PRODUCTION', text: 'PRODUCTION' },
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
});
