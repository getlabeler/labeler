import type { Page } from '@playwright/test';
import { test, expect, BASE_PORT, LIBRARY_KEY, SCHEMA_VERSION, type CurrentTabHarness } from './fixtures/extension';

/**
 * Reorder configurations in the Management View
 * (specs/06-user-interface/configuration-management/reordering/spec.md).
 * The spec Background mapped onto the mock hosts:
 * prod console → app.labeler.test (border), all prod → regex on app.labeler.test (banner),
 * staging → app.staging.labeler.test.
 */

const APP_URL = `http://app.labeler.test:${BASE_PORT}/?env=production`;
const ALL_PROD_REGEX = `^http://app\\.labeler\\.test:${BASE_PORT}/`;

const BACKGROUND = [
  {
    id: 'config-prod-console',
    name: 'Prod Console Guard',
    enabled: true,
    triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
    extractions: [],
    transformations: [],
    actions: [{ type: 'page-border', color: 'red', width: 4 }],
  },
  {
    id: 'config-all-prod',
    name: 'All Prod',
    enabled: true,
    triggers: [{ type: 'regex', pattern: ALL_PROD_REGEX }],
    extractions: [],
    transformations: [],
    actions: [{ type: 'banner', position: 'top', text: 'ALL PROD', color: '#dc2626' }],
  },
  {
    id: 'config-staging',
    name: 'Staging',
    enabled: true,
    triggers: [{ type: 'host', pattern: 'app.staging.labeler.test' }],
    extractions: [],
    transformations: [],
    actions: [],
  },
];
const IDS = BACKGROUND.map((c) => c.id);

const status = (panel: Page, id: string) => panel.getByTestId(`config-status-${id}`);
const shownOrder = (panel: Page) =>
  panel
    .locator('[data-testid^="config-card-"]')
    .evaluateAll((cards) => cards.map((c) => c.getAttribute('data-testid')!.replace('config-card-', '')));

const stored = (panel: Page) =>
  panel.evaluate(
    (libraryKey) =>
      new Promise<{ schemaVersion?: number; configurations: { id: string }[] }>((resolve) =>
        chrome.storage.local.get([libraryKey], (r) => {
          const lib = r[libraryKey] as { schemaVersion?: number; configurations?: { id: string }[] } | undefined;
          resolve({ schemaVersion: lib?.schemaVersion, configurations: lib?.configurations ?? [] });
        })
      ),
    LIBRARY_KEY
  );
const storedOrder = async (panel: Page) => (await stored(panel)).configurations.map((c) => c.id);

/** Counts storage writes that touch the library storage key, as seen by the side panel. */
async function countWrites(panel: Page) {
  await panel.evaluate((libraryKey) => {
    const w = window as unknown as { __configWrites: number };
    w.__configWrites = 0;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[libraryKey]) w.__configWrites += 1;
    });
  }, LIBRARY_KEY);
  return () => panel.evaluate(() => (window as unknown as { __configWrites: number }).__configWrites);
}

async function openManage(seedConfigurations: (c: unknown[]) => Promise<void>, currentTab: CurrentTabHarness) {
  await seedConfigurations(BACKGROUND);
  const { page, windowId } = await currentTab.openWindow(APP_URL);
  const panel = await currentTab.openSidePanel(windowId);
  await panel.getByTestId('btn-header-manage').click();
  await expect(panel.getByTestId('view-manage')).toBeVisible();
  await expect(status(panel, 'config-prod-console')).toHaveText('Applied');
  return { page, panel, windowId };
}

test.describe('Management View: reorder configurations', () => {
  test('keyboard lift, move and drop previews, then saves once to library storage', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const { panel } = await openManage(seedConfigurations, currentTab);
    const writes = await countWrites(panel);

    await panel.getByTestId('config-drag-handle-config-all-prod').focus();
    await panel.keyboard.press('Space');
    await expect(panel.getByTestId('btn-move-up-config-config-all-prod')).toBeVisible();

    await panel.keyboard.press('ArrowUp');
    await expect(status(panel, 'config-all-prod')).toHaveText('Applied');
    await expect(status(panel, 'config-prod-console')).toHaveText('⚠ Shadowed');
    await expect(panel.getByTestId('config-position-config-all-prod')).toHaveText('#1');
    expect(await storedOrder(panel)).toEqual(IDS);
    expect(await writes()).toBe(0);

    await panel.keyboard.press('Enter');
    await expect(panel.getByTestId('config-reorder-status')).toHaveText('Dropped All Prod at position 1 of 3');
    const expected = ['config-all-prod', 'config-prod-console', 'config-staging'];
    await expect.poll(() => storedOrder(panel)).toEqual(expected);
    expect((await stored(panel)).schemaVersion).toBe(SCHEMA_VERSION);
    expect(await writes()).toBe(1);
    await expect(status(panel, 'config-all-prod')).toHaveText('Applied');
    expect(await shownOrder(panel)).toEqual(expected);
  });

  test('End and Home move a lifted card to the last and first positions', async ({ seedConfigurations, currentTab }) => {
    const { panel } = await openManage(seedConfigurations, currentTab);
    const writes = await countWrites(panel);

    await panel.getByTestId('config-drag-handle-config-all-prod').focus();
    await panel.keyboard.press('Space');
    await expect(panel.getByTestId('btn-move-up-config-config-all-prod')).toBeVisible();

    await panel.keyboard.press('End');
    await expect(panel.getByTestId('config-position-config-all-prod')).toHaveText('#3');
    expect(await shownOrder(panel)).toEqual(['config-prod-console', 'config-staging', 'config-all-prod']);
    await expect(panel.getByTestId('btn-move-down-config-config-all-prod')).toBeDisabled();

    await panel.keyboard.press('Home');
    await expect(panel.getByTestId('config-position-config-all-prod')).toHaveText('#1');
    expect(await shownOrder(panel)).toEqual(['config-all-prod', 'config-prod-console', 'config-staging']);
    await expect(status(panel, 'config-all-prod')).toHaveText('Applied');
    await expect(status(panel, 'config-prod-console')).toHaveText('⚠ Shadowed');
    await expect(panel.getByTestId('btn-move-up-config-config-all-prod')).toBeDisabled();
    expect(await storedOrder(panel)).toEqual(IDS);
    expect(await writes()).toBe(0);

    await panel.keyboard.press('Enter');
    await expect.poll(() => storedOrder(panel)).toEqual(['config-all-prod', 'config-prod-console', 'config-staging']);
    expect(await writes()).toBe(1);
  });

  test('a drop changes the page indicators and the Current Tab View', async ({ seedConfigurations, currentTab }) => {
    const { page, panel } = await openManage(seedConfigurations, currentTab);
    await expect(page.locator('[data-testid="indicator-border"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toHaveCount(0);

    await panel.getByTestId('config-drag-handle-config-all-prod').focus();
    await panel.keyboard.press('Space');
    await panel.keyboard.press('ArrowUp');
    await panel.keyboard.press('Enter');

    await expect(page.locator('[data-testid="indicator-banner-top"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="indicator-border"]')).toHaveCount(0);

    await panel.getByTestId('btn-header-home').click();
    await expect(panel.getByTestId('applied-config-card')).toContainText('All Prod');
  });

  test('Escape restores the order and writes nothing', async ({ seedConfigurations, currentTab }) => {
    const { panel } = await openManage(seedConfigurations, currentTab);
    const writes = await countWrites(panel);

    await panel.getByTestId('config-drag-handle-config-prod-console').focus();
    await panel.keyboard.press('Space');
    await panel.keyboard.press('ArrowDown');
    await expect(status(panel, 'config-prod-console')).toHaveText('⚠ Shadowed');
    await panel.keyboard.press('Escape');

    await expect(status(panel, 'config-prod-console')).toHaveText('Applied');
    expect(await shownOrder(panel)).toEqual(IDS);
    expect(await storedOrder(panel)).toEqual(IDS);
    expect(await writes()).toBe(0);
  });

  test('a drop at the original position writes nothing', async ({ seedConfigurations, currentTab }) => {
    const { panel } = await openManage(seedConfigurations, currentTab);
    const writes = await countWrites(panel);

    await panel.getByTestId('config-drag-handle-config-all-prod').focus();
    await panel.keyboard.press('Space');
    await panel.keyboard.press('ArrowUp');
    await panel.keyboard.press('ArrowDown');
    await panel.keyboard.press('Enter');

    await expect(panel.getByTestId('btn-move-up-config-config-all-prod')).toHaveCount(0);
    expect(await storedOrder(panel)).toEqual(IDS);
    expect(await writes()).toBe(0);
  });

  test('drag and drop saves in one write', async ({ seedConfigurations, currentTab }) => {
    const { panel } = await openManage(seedConfigurations, currentTab);
    const writes = await countWrites(panel);

    await panel.evaluate(() => {
      const grip = document.querySelector('[data-testid="config-drag-handle-config-staging"]');
      const row = document.querySelector('[data-testid="config-row-config-prod-console"]');
      if (!grip || !row) throw new Error('Elements not found');
      const rect = row.getBoundingClientRect();
      const dt = new DataTransfer();
      const at = { bubbles: true, cancelable: true, dataTransfer: dt, clientY: rect.top + 2 };
      grip.dispatchEvent(new DragEvent('dragstart', at));
      row.dispatchEvent(new DragEvent('dragover', at));
      row.dispatchEvent(new DragEvent('drop', at));
      grip.dispatchEvent(new DragEvent('dragend', at));
    });

    const expected = ['config-staging', 'config-prod-console', 'config-all-prod'];
    await expect.poll(() => storedOrder(panel)).toEqual(expected);
    expect((await stored(panel)).schemaVersion).toBe(SCHEMA_VERSION);
    expect(await writes()).toBe(1);
    expect(await shownOrder(panel)).toEqual(expected);
  });

  test('search disables reordering', async ({ seedConfigurations, currentTab }) => {
    const { panel } = await openManage(seedConfigurations, currentTab);

    await panel.getByTestId('search-input').fill('All');
    await expect(panel.getByTestId('hint-reorder-disabled')).toHaveText('Clear search to reorder');
    await expect(panel.getByTestId('config-drag-handle-config-all-prod')).toBeDisabled();

    await panel.getByTestId('search-input').fill('');
    await expect(panel.getByTestId('hint-reorder-disabled')).toHaveCount(0);
    await expect(panel.getByTestId('config-drag-handle-config-all-prod')).toBeEnabled();
  });

  test('a card highlighted from Manage order can be moved at once', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations(BACKGROUND);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);

    await panel.getByTestId('btn-shadowed-manage-config-all-prod').click();
    await expect(panel.getByTestId('config-card-config-all-prod')).toHaveClass(/is-highlighted/);

    await panel.getByTestId('config-drag-handle-config-all-prod').click();
    await panel.getByTestId('btn-move-up-config-config-all-prod').click();
    await panel.getByTestId('search-input').click();

    await expect(status(panel, 'config-all-prod')).toHaveText('Applied');
    await expect.poll(() => storedOrder(panel)).toEqual(['config-all-prod', 'config-prod-console', 'config-staging']);
  });

  test('a stored order change elsewhere cancels the lift without a write', async ({
    seedConfigurations,
    currentTab,
  }) => {
    const { panel } = await openManage(seedConfigurations, currentTab);

    await panel.getByTestId('config-drag-handle-config-all-prod').focus();
    await panel.keyboard.press('Space');
    await panel.keyboard.press('ArrowUp');
    await expect(status(panel, 'config-all-prod')).toHaveText('Applied');

    const writes = await countWrites(panel);
    const elsewhere = ['config-staging', 'config-prod-console', 'config-all-prod'];
    await seedConfigurations(elsewhere.map((id) => BACKGROUND.find((c) => c.id === id)));

    await expect(panel.getByTestId('config-reorder-status')).toHaveText('Order changed elsewhere. Lift cancelled.');
    await expect(panel.locator('.reorderable-row.is-lifted')).toHaveCount(0);
    expect(await shownOrder(panel)).toEqual(elsewhere);
    await expect(status(panel, 'config-prod-console')).toHaveText('Applied');

    await panel.getByTestId('search-input').click();
    expect(await storedOrder(panel)).toEqual(elsewhere);
    // Only the other window's write; this side panel wrote nothing.
    expect(await writes()).toBe(1);
  });

  for (const [change, edit] of [
    ['a rename', (c: (typeof BACKGROUND)[number]) => ({ ...c, name: `${c.name} (renamed)` })],
    ['a toggle', (c: (typeof BACKGROUND)[number]) => ({ ...c, enabled: false })],
  ] as const) {
    test(`${change} elsewhere cancels the lift without a write`, async ({ seedConfigurations, currentTab }) => {
      const { panel } = await openManage(seedConfigurations, currentTab);

      await panel.getByTestId('config-drag-handle-config-all-prod').focus();
      await panel.keyboard.press('Space');
      await panel.keyboard.press('ArrowUp');
      await expect(status(panel, 'config-all-prod')).toHaveText('Applied');

      const writes = await countWrites(panel);
      // Another window changes the staging configuration; the stored order stays the same.
      await seedConfigurations(BACKGROUND.map((c) => (c.id === 'config-staging' ? edit(c) : c)));

      await expect(panel.getByTestId('config-reorder-status')).toHaveText('Order changed elsewhere. Lift cancelled.');
      await expect(panel.locator('.reorderable-row.is-lifted')).toHaveCount(0);
      expect(await shownOrder(panel)).toEqual(IDS);
      await expect(status(panel, 'config-prod-console')).toHaveText('Applied');

      await panel.getByTestId('search-input').click();
      expect(await storedOrder(panel)).toEqual(IDS);
      // Only the other window's write; this side panel wrote nothing.
      expect(await writes()).toBe(1);
    });
  }
});

