import type { BrowserContext, Worker } from '@playwright/test';
import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * First-Match-Wins (specs/spec.md "Evaluation Precedence") applies to the background
 * worker too. When configuration 1 matches the page, a lower configuration 2 must not
 * group or label the tab, even when only configuration 2 has a tab action.
 */

const SITE_URL = `http://app.labeler.test:${BASE_PORT}/?env=production`;
const SITE_URL_PATTERN = `http://app.labeler.test:${BASE_PORT}/*`;

// Time for the background worker to react to tabs.onUpdated / tabs.onActivated.
const SYNC_SETTLE_MS = 1500;

function getServiceWorker(context: BrowserContext, extensionId: string): Worker {
  const worker = context.serviceWorkers().find((w) => w.url().includes(extensionId));
  if (!worker) throw new Error('Labeler service worker not found');
  return worker;
}

async function getSiteTabGroupId(worker: Worker): Promise<number> {
  return worker.evaluate(async (pattern) => {
    const [tab] = await chrome.tabs.query({ url: pattern });
    if (!tab) throw new Error(`No tab matches ${pattern}`);
    return tab.groupId;
  }, SITE_URL_PATTERN);
}

test.describe('Shared matching: background follows First-Match-Wins', () => {
  test('a lower configuration with a tab action does not group the tab when a higher configuration matches', async ({
    page,
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'first-banner-only',
        name: 'First: banner only',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
        actions: [{ type: 'banner', position: 'top', text: 'FIRST MATCH', color: '#10b981' }],
      },
      {
        id: 'second-tab-group',
        name: 'Second: tab group',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
        actions: [{ type: 'browser-tab', text: 'WRONG', mode: 'prefix', color: '#ef4444', groupTab: true }],
      },
    ]);

    await page.goto(SITE_URL);
    await expect(page.locator('h1')).toHaveText('Acme Console (Vanilla MPA)');

    const banner = page.locator('[data-testid="indicator-banner-top"]');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('FIRST MATCH');

    const worker = getServiceWorker(context, extensionId);
    await page.waitForTimeout(SYNC_SETTLE_MS);

    await expect(page).not.toHaveTitle(/WRONG/);
    expect(await getSiteTabGroupId(worker)).toBe(-1);

    // Tab activation must not group the tab either.
    const other = await context.newPage();
    await other.bringToFront();
    await page.bringToFront();
    await page.waitForTimeout(SYNC_SETTLE_MS);
    expect(await getSiteTabGroupId(worker)).toBe(-1);
    await expect(page).not.toHaveTitle(/WRONG/);
    await other.close();
  });
});
