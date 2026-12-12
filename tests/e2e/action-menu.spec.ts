import type { BrowserContext, Page } from '@playwright/test';
import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';

/**
 * Action card menu (specs/06-user-interface/multiple-actions/spec.md §3, Action Menu,
 * Cloning Actions, Disabling Actions). The edit icon is the only top-level control on an
 * action card. Hover or click opens Edit, Clone, Disable/Enable, Delete.
 */

type StoredAction = { type: string; text?: string; enabled?: boolean };
type StoredConfig = { actions: StoredAction[] };

const SITE = `http://app.labeler.test:${BASE_PORT}/`;

const twoBanners = [
  { type: 'banner', position: 'top', color: '#b91c1c', text: 'ONE' },
  { type: 'banner', position: 'bottom', color: '#2563eb', text: 'TWO' },
];

const seedAndEdit = async (
  context: BrowserContext,
  extensionId: string,
  seedConfigurations: (configs: unknown[]) => Promise<void>,
  actions: object[],
) => {
  await seedConfigurations([
    {
      id: 'config-action-menu',
      name: 'Action Menu Test',
      enabled: true,
      triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
      extractions: [],
      transformations: [],
      actions,
    },
  ]);
  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/index.html`);
  await panel.click('[data-testid="btn-header-manage"]');
  await panel.click('[data-testid^="config-card-"]');
  await expect(panel.locator('[data-testid="view-add-config"]')).toBeVisible();
  return panel;
};

const storedActions = (page: Page) =>
  page.evaluate(
    (libraryKey) =>
      new Promise<StoredAction[]>((resolve) => {
        chrome.storage.local.get(libraryKey, (res) => {
          const lib = res[libraryKey] as { configurations?: StoredConfig[] } | undefined;
          resolve(lib?.configurations?.[0]?.actions ?? []);
        });
      }),
    LIBRARY_KEY,
  );

const saveConfig = async (panel: Page) => {
  await panel.click('[data-testid="btn-save-config"]');
  await expect(panel.locator('[data-testid="view-manage"]')).toBeVisible();
};

test.describe('Action card menu', () => {
  test('the edit icon is the only top-level control and opens the menu on hover', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    const panel = await seedAndEdit(context, extensionId, seedConfigurations, twoBanners);
    const card = panel.locator('[data-testid="action-item-0"]');
    const trigger = panel.locator('[data-testid="btn-action-menu-0"]');

    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-label', 'Action 1 menu');
    await expect(trigger.locator('svg.icon-edit')).toHaveCount(1);
    // No top-level trash can or edit button while the menu is closed.
    await expect(card.locator('svg.icon-trash')).toHaveCount(0);
    await expect(card.locator('button')).toHaveCount(1);
    await expect(panel.locator('[data-testid="btn-delete-action-0"]')).toHaveCount(0);

    await trigger.hover();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(card.getByRole('menuitem')).toHaveText(['Edit', 'Clone', 'Disable', 'Delete']);
    await expect(panel.locator('[data-testid="btn-edit-action-0"] svg.icon-edit')).toHaveCount(1);
    await expect(panel.locator('[data-testid="btn-delete-action-0"] svg.icon-trash')).toHaveCount(1);

    // Moving the pointer away closes a hover-opened menu.
    await panel.locator('[data-testid="input-config-name"]').hover();
    await expect(card.getByRole('menu')).toHaveCount(0);
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  test('a click opens the menu and keeps it open after the pointer leaves', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    const panel = await seedAndEdit(context, extensionId, seedConfigurations, twoBanners);
    const trigger = panel.locator('[data-testid="btn-action-menu-1"]');

    await trigger.click();
    await panel.locator('[data-testid="input-config-name"]').hover();
    await panel.waitForTimeout(400); // longer than the 200 ms hover close delay
    await expect(panel.locator('[data-testid="btn-edit-action-1"]')).toBeVisible();

    await panel.keyboard.press('Escape');
    await expect(panel.locator('[data-testid="btn-edit-action-1"]')).toHaveCount(0);

    // A second click on an open, clicked menu closes it.
    await trigger.click();
    await expect(panel.locator('[data-testid="btn-edit-action-1"]')).toBeVisible();
    await trigger.click();
    await expect(panel.locator('[data-testid="btn-edit-action-1"]')).toHaveCount(0);
  });

  test('the keyboard opens the menu, arrow keys move between items, and Escape returns focus', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    const panel = await seedAndEdit(context, extensionId, seedConfigurations, twoBanners);
    const trigger = panel.locator('[data-testid="btn-action-menu-0"]');

    await trigger.focus();
    await panel.keyboard.press('Enter');
    await expect(panel.locator('[data-testid="btn-edit-action-0"]')).toBeFocused();
    await panel.keyboard.press('ArrowDown');
    await expect(panel.locator('[data-testid="btn-clone-action-0"]')).toBeFocused();
    await panel.keyboard.press('End');
    await expect(panel.locator('[data-testid="btn-delete-action-0"]')).toBeFocused();
    await panel.keyboard.press('ArrowDown');
    await expect(panel.locator('[data-testid="btn-edit-action-0"]')).toBeFocused();
    await panel.keyboard.press('Escape');
    await expect(panel.locator('[data-testid="btn-edit-action-0"]')).toHaveCount(0);
    await expect(trigger).toBeFocused();

    // Space opens it too; Tab past the last item closes it.
    await panel.keyboard.press('Space');
    await expect(panel.locator('[data-testid="btn-edit-action-0"]')).toBeFocused();
    await panel.keyboard.press('End');
    await panel.keyboard.press('Tab');
    await expect(panel.locator('[data-testid="btn-delete-action-0"]')).toHaveCount(0);
  });

  test('only one action menu is open at a time', async ({ context, extensionId, seedConfigurations }) => {
    const panel = await seedAndEdit(context, extensionId, seedConfigurations, twoBanners);
    // Pin the lower menu with a click, then hover the upper trigger (the open menu covers the cards below it).
    await panel.click('[data-testid="btn-action-menu-1"]');
    await expect(panel.locator('[data-testid="btn-edit-action-1"]')).toBeVisible();

    await panel.locator('[data-testid="btn-action-menu-0"]').hover();
    await expect(panel.locator('[data-testid="btn-edit-action-0"]')).toBeVisible();
    await expect(panel.locator('[data-testid="btn-edit-action-1"]')).toHaveCount(0);
    await expect(panel.getByRole('menu')).toHaveCount(1);
  });

  test('Edit from the menu opens the inline editor', async ({ context, extensionId, seedConfigurations }) => {
    const panel = await seedAndEdit(context, extensionId, seedConfigurations, twoBanners);
    await panel.locator('[data-testid="btn-action-menu-1"]').hover();
    await panel.click('[data-testid="btn-edit-action-1"]');
    await expect(panel.locator('[data-testid="input-banner-text"]')).toHaveValue('TWO');
  });

  test('Clone inserts a copy after the action and saves it', async ({ context, extensionId, seedConfigurations }) => {
    const panel = await seedAndEdit(context, extensionId, seedConfigurations, twoBanners);

    await panel.click('[data-testid="btn-action-menu-0"]');
    await panel.click('[data-testid="btn-clone-action-0"]');

    await expect(panel.locator('[data-testid^="action-item-"]')).toHaveCount(3);
    await expect(panel.locator('[data-testid="action-summary-0"]')).toContainText('ONE');
    await expect(panel.locator('[data-testid="action-summary-1"]')).toContainText('ONE');
    await expect(panel.locator('[data-testid="action-summary-2"]')).toContainText('TWO');
    // Clone changes only the unsaved form.
    expect((await storedActions(panel)).length).toBe(2);

    await saveConfig(panel);
    const stored = await storedActions(panel);
    expect(stored.map((a) => a.text)).toEqual(['ONE', 'ONE', 'TWO']);
  });

  test('Disable switches one action off on the page, and Enable switches it back on', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    const panel = await seedAndEdit(context, extensionId, seedConfigurations, twoBanners);

    await panel.click('[data-testid="btn-action-menu-0"]');
    await panel.click('[data-testid="btn-toggle-action-0"]');
    await expect(panel.locator('[data-testid="action-disabled-0"]')).toHaveText('Disabled');
    await expect(panel.locator('[data-testid="action-item-0"]')).toHaveClass(/is-disabled/);
    await expect(panel.locator('[data-testid="action-disabled-1"]')).toHaveCount(0);

    await panel.click('[data-testid="btn-action-menu-0"]');
    await expect(panel.locator('[data-testid="btn-toggle-action-0"]')).toHaveText('Enable');
    await panel.keyboard.press('Escape');

    await saveConfig(panel);
    let stored = await storedActions(panel);
    expect(stored[0].enabled).toBe(false);
    expect('enabled' in stored[1]).toBe(false);

    const site = await context.newPage();
    await site.goto(SITE);
    await expect(site.locator('[data-testid="indicator-banner-bottom"]')).toContainText('TWO');
    await expect(site.locator('[data-testid="indicator-banner-top"]')).toHaveCount(0);

    // Enable again: the key is removed, and the banner comes back.
    await panel.click('[data-testid^="config-card-"]');
    await panel.click('[data-testid="btn-action-menu-0"]');
    await panel.click('[data-testid="btn-toggle-action-0"]');
    await expect(panel.locator('[data-testid="action-disabled-0"]')).toHaveCount(0);
    await saveConfig(panel);
    stored = await storedActions(panel);
    expect('enabled' in stored[0]).toBe(false);
    await expect(site.locator('[data-testid="indicator-banner-top"]')).toContainText('ONE');
  });

  test('editing a disabled action keeps it disabled', async ({ context, extensionId, seedConfigurations }) => {
    const panel = await seedAndEdit(context, extensionId, seedConfigurations, [
      { ...twoBanners[0], enabled: false },
      twoBanners[1],
    ]);
    await expect(panel.locator('[data-testid="action-disabled-0"]')).toBeVisible();

    await panel.click('[data-testid="btn-action-menu-0"]');
    await panel.click('[data-testid="btn-edit-action-0"]');
    await panel.fill('[data-testid="input-banner-text"]', 'ONE EDITED');
    await panel.click('[data-testid="btn-save-action"]');
    await expect(panel.locator('[data-testid="action-disabled-0"]')).toBeVisible();

    await saveConfig(panel);
    const stored = await storedActions(panel);
    expect(stored[0]).toMatchObject({ text: 'ONE EDITED', enabled: false });
  });
});
