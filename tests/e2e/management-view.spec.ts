import type { Page } from '@playwright/test';
import { test, expect, BASE_PORT, type CurrentTabHarness } from './fixtures/extension';

/**
 * Management View: status pills, enable toggle, delete, search hint and the
 * "Manage order" highlight (specs/06-user-interface/configuration-management/spec.md).
 * The spec Background mapped onto the mock hosts:
 * prod console → app.labeler.test, all prod → regex on app.labeler.test.
 */

const APP_URL = `http://app.labeler.test:${BASE_PORT}/?env=production`;
const SPA_URL = `http://spa.labeler.test:${BASE_PORT}/dashboard`;

const config = (id: string, name: string, pattern: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  isActive: true,
  triggers: [{ type: 'domain', pattern, matchType: 'exact' }],
  extractions: [],
  transformations: [],
  actions: [{ type: 'page_border', color: 'red', width: '4px' }],
  ...extra,
});

const ALL_PROD_REGEX = `^http://app\\.labeler\\.test:${BASE_PORT}/`;
const BACKGROUND = [
  config('config-prod-console', 'Prod Console Guard', 'app.labeler.test'),
  config('config-all-prod', 'All Prod', ALL_PROD_REGEX, {
    triggers: [{ type: 'regex', pattern: ALL_PROD_REGEX }],
  }),
];

const status = (panel: Page, id: string) => panel.getByTestId(`config-status-${id}`);

const storedConfigurations = (panel: Page) =>
  panel.evaluate(
    () =>
      new Promise<{ configurations: { id: string; isActive?: boolean }[]; labeler_rules: { id: string }[] }>(
        (resolve) =>
          chrome.storage.local.get(['configurations', 'labeler_rules'], (r) =>
            resolve({ configurations: r.configurations ?? [], labeler_rules: r.labeler_rules ?? [] })
          )
      )
  );

async function openManage(
  seedConfigurations: (c: unknown[]) => Promise<void>,
  currentTab: CurrentTabHarness,
  configs: unknown[] = BACKGROUND
) {
  await seedConfigurations(configs);
  const { windowId } = await currentTab.openWindow(APP_URL);
  const panel = await currentTab.openSidePanel(windowId);
  await panel.getByTestId('btn-header-manage').click();
  await expect(panel.getByTestId('view-manage')).toBeVisible();
  return { panel, windowId };
}

test.describe('Management View: status pills', () => {
  test('cards show status for the current page', async ({ seedConfigurations, currentTab }) => {
    const { panel } = await openManage(seedConfigurations, currentTab);

    await expect(status(panel, 'config-prod-console')).toHaveText('Applied');
    await expect(status(panel, 'config-all-prod')).toHaveText('⚠ Shadowed');
    await expect(status(panel, 'config-all-prod')).toHaveAttribute('title', 'Hidden by #1 Prod Console Guard');
    await expect(panel.getByTestId('config-card-config-all-prod')).toContainText('Hidden by #1 Prod Console Guard');
    for (const tid of ['config-name', 'config-pattern', 'config-actions', 'toggle-active', 'menu-wrapper']) {
      await expect(panel.getByTestId(`${tid}-config-all-prod`)).toBeVisible();
    }
  });

  test('enable toggle saves isActive and updates status at once', async ({ seedConfigurations, currentTab }) => {
    const { panel } = await openManage(seedConfigurations, currentTab);

    await panel.getByTestId('toggle-active-config-prod-console').click();
    await expect(status(panel, 'config-prod-console')).toHaveText('Disabled');
    await expect(status(panel, 'config-all-prod')).toHaveText('Applied');
    const stored = await storedConfigurations(panel);
    expect(stored.configurations.find((c) => c.id === 'config-prod-console')?.isActive).toBe(false);
  });

  test('the edit icon opens the configuration menu on hover', async ({ seedConfigurations, currentTab }) => {
    const { panel } = await openManage(seedConfigurations, currentTab);
    const trigger = panel.getByTestId('menu-trigger-config-prod-console');

    await expect(trigger.locator('svg.icon-edit')).toHaveCount(1);
    await expect(trigger).not.toHaveText('⋮');
    await trigger.hover();
    await expect(panel.getByTestId('menu-wrapper-config-prod-console').getByRole('menuitem')).toHaveText([
      'Edit',
      'Clone',
      'Disable',
      'Share…',
      'Delete',
    ]);
    // Hover does not open the Edit Configuration View; only a card-body click does.
    await expect(panel.getByTestId('view-manage')).toBeVisible();

    await panel.getByTestId('search-input').hover();
    await expect(panel.getByTestId('btn-delete-config-prod-console')).toHaveCount(0);
  });

  test('delete removes the configuration at once and updates status', async ({ seedConfigurations, currentTab }) => {
    const { panel } = await openManage(seedConfigurations, currentTab);

    await panel.getByTestId('menu-trigger-config-prod-console').click();
    await panel.getByTestId('btn-delete-config-prod-console').click();
    await expect(panel.getByTestId('config-card-config-prod-console')).toHaveCount(0);
    await expect(status(panel, 'config-all-prod')).toHaveText('Applied');
    const stored = await storedConfigurations(panel);
    expect(stored.configurations.map((c) => c.id)).toEqual(['config-all-prod']);
    expect(stored.labeler_rules.map((c) => c.id)).toEqual(['config-all-prod']);
  });

  test('status follows a tab change in the side panel window', async ({ seedConfigurations, currentTab }) => {
    const { panel, windowId } = await openManage(seedConfigurations, currentTab);
    await expect(status(panel, 'config-prod-console')).toHaveText('Applied');

    await currentTab.openTab(windowId, SPA_URL);
    await expect(status(panel, 'config-prod-console')).toHaveText('No match');
    await expect(status(panel, 'config-all-prod')).toHaveText('No match');
  });

  test('search shows "Clear search to reorder" while text is present', async ({ seedConfigurations, currentTab }) => {
    const { panel } = await openManage(seedConfigurations, currentTab);
    await expect(panel.getByTestId('hint-reorder-disabled')).toHaveCount(0);

    await panel.getByTestId('search-input').fill('All');
    await expect(panel.locator('[data-testid^="config-card-"]')).toHaveCount(1);
    await expect(panel.getByTestId('config-card-config-all-prod')).toBeVisible();
    await expect(panel.getByTestId('hint-reorder-disabled')).toHaveText('Clear search to reorder');

    await panel.getByTestId('search-input').fill('');
    await expect(panel.getByTestId('hint-reorder-disabled')).toHaveCount(0);
  });

  test('Manage order scrolls to the shadowed card and highlights it for a short time', async ({
    seedConfigurations,
    currentTab,
  }) => {
    // Many configurations before the shadowed one so it starts below the fold.
    const fillers = Array.from({ length: 12 }, (_, i) => config(`config-filler-${i}`, `Filler ${i}`, `filler-${i}.test`));
    await seedConfigurations([BACKGROUND[0], ...fillers, BACKGROUND[1]]);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);
    await panel.setViewportSize({ width: 400, height: 600 });

    await panel.getByTestId('btn-shadowed-manage-config-all-prod').click();
    const card = panel.getByTestId('config-card-config-all-prod');
    await expect(card).toHaveClass(/is-highlighted/);
    await expect(card).toBeInViewport();
    await expect(panel.locator('.is-highlighted')).toHaveCount(1);
    await expect(card).not.toHaveClass(/is-highlighted/, { timeout: 5000 });
  });

  test('the header Manage button highlights nothing', async ({ seedConfigurations, currentTab }) => {
    const { panel } = await openManage(seedConfigurations, currentTab);
    await expect(panel.locator('.is-highlighted')).toHaveCount(0);
  });
});
