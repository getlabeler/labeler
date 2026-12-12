import type { BrowserContext, Worker } from '@playwright/test';
import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Labeler must only ungroup tabs from native Chrome tab groups that Labeler created.
 * Tab groups the user created by hand must never be touched by the background worker.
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

/** Puts the site tab into a new tab group, the same way a user does by hand. */
async function createUserGroupAroundSiteTab(worker: Worker): Promise<number> {
  return worker.evaluate(async (pattern) => {
    const [tab] = await chrome.tabs.query({ url: pattern });
    if (!tab?.id) throw new Error(`No tab matches ${pattern}`);
    const groupId = await chrome.tabs.group({ tabIds: [tab.id] });
    await chrome.tabGroups.update(groupId, { title: 'My Own Group', color: 'purple' });
    return groupId;
  }, SITE_URL_PATTERN);
}

async function getGroupTitle(worker: Worker, groupId: number): Promise<string | undefined> {
  return worker.evaluate(async (id) => (await chrome.tabGroups.get(id)).title, groupId);
}

async function getGroup(
  worker: Worker,
  groupId: number
): Promise<{ title?: string; color: chrome.tabGroups.ColorEnum }> {
  return worker.evaluate(async (id) => {
    const g = await chrome.tabGroups.get(id);
    return { title: g.title, color: g.color };
  }, groupId);
}

test.describe('Tab groups: Labeler leaves user-created groups alone', () => {
  test('keeps a tab in its user-created group when no configuration matches (reload and activation)', async ({
    page,
    context,
    extensionId,
  }) => {
    await page.goto(SITE_URL);
    await expect(page.locator('h1')).toHaveText('Acme Console (Vanilla MPA)');

    const worker = getServiceWorker(context, extensionId);
    const userGroupId = await createUserGroupAroundSiteTab(worker);
    expect(userGroupId).toBeGreaterThan(-1);
    expect(await getSiteTabGroupId(worker)).toBe(userGroupId);

    // Page load (tabs.onUpdated status "complete")
    await page.reload();
    await expect(page.locator('h1')).toHaveText('Acme Console (Vanilla MPA)');
    await page.waitForTimeout(SYNC_SETTLE_MS);
    expect(await getSiteTabGroupId(worker)).toBe(userGroupId);

    // Tab activation (tabs.onActivated): switch away and back
    const other = await context.newPage();
    await other.bringToFront();
    await page.bringToFront();
    await page.waitForTimeout(SYNC_SETTLE_MS);
    expect(await getSiteTabGroupId(worker)).toBe(userGroupId);
    expect(await getGroupTitle(worker, userGroupId)).toBe('My Own Group');
    await other.close();
  });

  test('keeps a tab in its user-created group when a matching tab action has groupTab off', async ({
    page,
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'tab-no-group',
        name: 'Tab action without grouping',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
        actions: [{ type: 'browser-tab', text: '[STAGING]', mode: 'prefix', color: '#ef4444', groupTab: false }],
      },
    ]);

    await page.goto(SITE_URL);
    await expect(page).toHaveTitle(/\[STAGING\]/);

    const worker = getServiceWorker(context, extensionId);
    const userGroupId = await createUserGroupAroundSiteTab(worker);

    await page.reload();
    await expect(page).toHaveTitle(/\[STAGING\]/);
    await page.waitForTimeout(SYNC_SETTLE_MS);

    expect(await getSiteTabGroupId(worker)).toBe(userGroupId);
    expect(await getGroupTitle(worker, userGroupId)).toBe('My Own Group');
  });

  test('still groups a matching tab and ungroups it from its own group when the configuration is disabled', async ({
    page,
    context,
    extensionId,
    seedConfigurations,
  }) => {
    const config = {
      id: 'tab-with-group',
      name: 'Tab action with grouping',
      enabled: true,
      triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
      actions: [{ type: 'browser-tab', text: 'STAGING', mode: 'prefix', color: '#ef4444', groupTab: true }],
    };
    await seedConfigurations([config]);

    await page.goto(SITE_URL);
    const worker = getServiceWorker(context, extensionId);

    await expect.poll(() => getSiteTabGroupId(worker)).toBeGreaterThan(-1);
    const labelerGroupId = await getSiteTabGroupId(worker);
    await expect.poll(() => getGroupTitle(worker, labelerGroupId)).toBe('STAGING');

    await seedConfigurations([{ ...config, enabled: false }]);
    await page.reload();

    await expect.poll(() => getSiteTabGroupId(worker)).toBe(-1);
  });

  test('maps arbitrary hex and rgb colors to the nearest Chrome tab group color', async ({
    page,
    context,
    extensionId,
    seedConfigurations,
  }) => {
    const makeConfig = (text: string, color: string) => ({
      id: 'tab-color-mapping',
      name: 'Tab group color mapping',
      enabled: true,
      triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
      actions: [{ type: 'browser-tab', text, mode: 'prefix', color, groupTab: true }],
    });

    await seedConfigurations([makeConfig('PROD', '#D32F2F')]);
    await page.goto(SITE_URL);
    const worker = getServiceWorker(context, extensionId);

    await expect.poll(async () => {
      const id = await getSiteTabGroupId(worker);
      return id > -1 ? getGroup(worker, id) : null;
    }).toEqual({ title: 'PROD', color: 'red' });

    // Color wheel writes rgb(...) — verify it maps to orange rather than falling back to cyan.
    await seedConfigurations([makeConfig('STAGE', 'rgb(245, 124, 0)')]);
    await page.reload();
    await expect.poll(async () => {
      const id = await getSiteTabGroupId(worker);
      return id > -1 ? getGroup(worker, id) : null;
    }).toEqual({ title: 'STAGE', color: 'orange' });

    // Verify a Material green hex maps to green.
    await seedConfigurations([makeConfig('DEV', '#2e7d32')]);
    await page.reload();
    await expect.poll(async () => {
      const id = await getSiteTabGroupId(worker);
      return id > -1 ? getGroup(worker, id) : null;
    }).toEqual({ title: 'DEV', color: 'green' });
  });
});
