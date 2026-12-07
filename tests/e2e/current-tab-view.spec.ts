import type { Page } from '@playwright/test';
import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Current Tab View: open on it and show the Applied section
 * (specs/06-user-interface/current-tab-view/spec.md §1.1–1.6, §1.9).
 * The "current tab" is chosen with the test-only harness in fixtures/extension.ts.
 */

const APP_URL = `http://app.labeler.test:${BASE_PORT}/?env=production`;
const SPA_URL = `http://spa.labeler.test:${BASE_PORT}/dashboard`;
const UNRELATED_URL = `http://other.domain.local:${BASE_PORT}/`;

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

const CONFIGS = [
  config('config-spa-org', 'SPA Org Route', `^http://spa\\.labeler\\.test:${BASE_PORT}/org/`, {
    triggers: [{ type: 'regex', pattern: `^http://spa\\.labeler\\.test:${BASE_PORT}/org/` }],
  }),
  config('config-app', 'App Guard', 'app.labeler.test', {
    triggers: [
      { type: 'domain', pattern: 'app.labeler.test', matchType: 'exact' },
      { type: 'domain', pattern: 'app2.labeler.test', matchType: 'exact' },
    ],
  }),
  config('config-spa', 'SPA Guard', 'spa.labeler.test'),
];

const applied = (panel: Page) => panel.getByTestId('applied-config-card');

test.describe('Current Tab View: Applied section', () => {
  test('opens on the Current Tab View and shows the applied configuration', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations(CONFIGS);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);

    await expect(panel.getByTestId('view-current-tab')).toBeVisible();
    await expect(panel.getByTestId('view-manage')).toHaveCount(0);
    await expect(applied(panel)).toContainText('#2');
    await expect(applied(panel)).toContainText('App Guard');
    await expect(applied(panel)).toContainText('app.labeler.test');
    await expect(applied(panel)).toContainText('+1 more');
    await expect(applied(panel)).toContainText('1 action');
  });

  test('does not remember the last view when reopened', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations(CONFIGS);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);
    await panel.getByTestId('btn-header-manage').click();
    await expect(panel.getByTestId('view-manage')).toBeVisible();

    await panel.reload();
    await expect(panel.getByTestId('view-current-tab')).toBeVisible();
  });

  test('shows the empty state on a page that no configuration matches', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations(CONFIGS);
    const { windowId } = await currentTab.openWindow(UNRELATED_URL);
    const panel = await currentTab.openSidePanel(windowId);

    await expect(panel.getByTestId('applied-empty')).toHaveText('No configuration applies to this page');
    await expect(applied(panel)).toHaveCount(0);
  });

  test('shows the empty state on a browser page (chrome://, edge://) without errors', async ({ seedConfigurations, currentTab, browserTarget }) => {
    await seedConfigurations(CONFIGS);
    // Edge redirects chrome:// URLs to edge://, so open its own scheme.
    const scheme = browserTarget === 'msedge' ? 'edge' : 'chrome';
    const { windowId } = await currentTab.openWindow(`${scheme}://version/`);
    const panel = await currentTab.openSidePanel(windowId);
    const errors: string[] = [];
    panel.on('pageerror', (e) => errors.push(e.message));

    await expect(panel.getByTestId('applied-empty')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('follows tab switches in the side panel window', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations(CONFIGS);
    const { windowId, tabId: appTabId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);
    await expect(applied(panel)).toContainText('App Guard');

    await currentTab.openTab(windowId, SPA_URL);
    await expect(applied(panel)).toContainText('SPA Guard');

    await currentTab.activate(appTabId);
    await expect(applied(panel)).toContainText('App Guard');
  });

  test('follows client-side (pushState) navigation', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations(CONFIGS);
    const { page, windowId } = await currentTab.openWindow(SPA_URL);
    const panel = await currentTab.openSidePanel(windowId);
    await expect(applied(panel)).toContainText('SPA Guard');

    await page.evaluate(() => history.pushState({}, '', '/org/alpha/env/prod'));
    await expect(applied(panel)).toContainText('SPA Org Route');

    await page.evaluate(() => history.replaceState({}, '', '/dashboard'));
    await expect(applied(panel)).toContainText('SPA Guard');
  });

  test('follows storage changes', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations(CONFIGS);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);
    await expect(applied(panel)).toContainText('App Guard');

    // Another window disables the applied configuration.
    await seedConfigurations(CONFIGS.map((c) => (c.id === 'config-app' ? { ...c, isActive: false } : c)));
    await expect(panel.getByTestId('applied-empty')).toBeVisible();
  });

  test('clicking the applied card opens Edit, and Cancel and Save return to the Current Tab View', async ({
    seedConfigurations,
    currentTab,
  }) => {
    await seedConfigurations(CONFIGS);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);

    await applied(panel).click();
    await expect(panel.getByTestId('view-add-config')).toBeVisible();
    await expect(panel.getByTestId('input-config-name')).toHaveValue('App Guard');
    await panel.getByTestId('btn-cancel').click();
    await expect(panel.getByTestId('view-current-tab')).toBeVisible();

    await applied(panel).click();
    await panel.getByTestId('input-config-name').fill('App Guard Renamed');
    await panel.getByTestId('btn-save-config').click();
    await expect(panel.getByTestId('view-current-tab')).toBeVisible();
    await expect(applied(panel)).toContainText('App Guard Renamed');
  });

  test('Save and Cancel return to the Management View when the form was opened there', async ({
    seedConfigurations,
    currentTab,
  }) => {
    await seedConfigurations(CONFIGS);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);

    await panel.getByTestId('btn-header-manage').click();
    await panel.getByTestId('config-card-config-spa').click();
    await panel.getByTestId('btn-cancel').click();
    await expect(panel.getByTestId('view-manage')).toBeVisible();

    await panel.getByTestId('btn-header-add').click();
    await panel.getByTestId('btn-cancel').click();
    await expect(panel.getByTestId('view-manage')).toBeVisible();
  });

  test('header home opens the Current Tab View from Manage, Add and Edit', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations(CONFIGS);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);
    const home = panel.getByTestId('btn-header-home');
    await expect(home).toContainText('Labeler');

    await panel.getByTestId('btn-header-manage').click();
    await home.click();
    await expect(panel.getByTestId('view-current-tab')).toBeVisible();

    await panel.getByTestId('btn-header-add').click();
    await expect(panel.getByTestId('view-add-config')).toBeVisible();
    await home.click();
    await expect(panel.getByTestId('view-current-tab')).toBeVisible();

    await applied(panel).click();
    await expect(panel.getByTestId('view-add-config')).toBeVisible();
    await home.click();
    await expect(panel.getByTestId('view-current-tab')).toBeVisible();
  });
});

/**
 * Shadowed warning and All Configurations (spec §1.5, §1.7, §1.8).
 * The spec Background mapped onto the mock hosts:
 * prod console → app.labeler.test, all prod → regex on app.labeler.test, staging → spa.labeler.test.
 */
const BACKGROUND = [
  config('config-prod-console', 'Prod Console Guard', 'app.labeler.test'),
  config('config-all-prod', 'All Prod', `^http://app\\.labeler\\.test:${BASE_PORT}/`, {
    triggers: [{ type: 'regex', pattern: `^http://app\\.labeler\\.test:${BASE_PORT}/` }],
  }),
  config('config-staging', 'Staging', 'spa.labeler.test'),
  config('config-old-prod', 'Old prod rule', 'app.labeler.test', { isActive: false }),
];

const status = (panel: Page, id: string) => panel.getByTestId(`config-status-${id}`);

test.describe('Current Tab View: Shadowed warning and All Configurations', () => {
  test('sections are in order and show applied, shadowed, no match and disabled statuses', async ({
    seedConfigurations,
    currentTab,
  }) => {
    await seedConfigurations(BACKGROUND);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);

    const sectionIds = await panel
      .getByTestId('view-current-tab')
      .locator(':scope > [data-testid^="section-"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(sectionIds).toEqual(['section-applied', 'section-shadowed', 'section-all-configurations']);

    await expect(applied(panel)).toContainText('Prod Console Guard');
    const shadowed = panel.getByTestId('section-shadowed');
    await expect(shadowed).toContainText('⚠ 1 configuration matches this page but is hidden');
    const item = panel.getByTestId('shadowed-item-config-all-prod');
    await expect(item).toContainText('#2');
    await expect(item).toContainText('All Prod');
    await expect(item).toContainText('Hidden by #1 Prod Console Guard');
    await expect(panel.getByTestId('btn-shadowed-manage-config-all-prod')).toHaveText('Manage order');
    await expect(panel.getByTestId('shadowed-item-config-old-prod')).toHaveCount(0);

    await expect(status(panel, 'config-prod-console')).toHaveText('Applied');
    await expect(status(panel, 'config-all-prod')).toHaveText('⚠ Shadowed');
    await expect(status(panel, 'config-all-prod')).toHaveAttribute('title', 'Hidden by #1 Prod Console Guard');
    await expect(panel.getByTestId('all-config-row-config-all-prod')).toContainText('Hidden by #1 Prod Console Guard');
    await expect(status(panel, 'config-staging')).toHaveText('No match');
    await expect(status(panel, 'config-old-prod')).toHaveText('Disabled');
    await expect(panel.getByTestId('all-config-row-config-old-prod')).toContainText('#4');
  });

  test('the shadowed warning is absent when nothing is shadowed', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations(BACKGROUND);
    const { windowId } = await currentTab.openWindow(SPA_URL);
    const panel = await currentTab.openSidePanel(windowId);

    await expect(applied(panel)).toContainText('Staging');
    await expect(panel.getByTestId('section-shadowed')).toHaveCount(0);
  });

  test('no configuration applies: no warning and every configuration is listed', async ({
    seedConfigurations,
    currentTab,
  }) => {
    await seedConfigurations(BACKGROUND);
    const { windowId } = await currentTab.openWindow(UNRELATED_URL);
    const panel = await currentTab.openSidePanel(windowId);

    await expect(panel.getByTestId('applied-empty')).toHaveText('No configuration applies to this page');
    await expect(panel.getByTestId('section-shadowed')).toHaveCount(0);
    await expect(
      panel.getByTestId('section-all-configurations').locator('[data-testid^="all-config-row-"]')
    ).toHaveCount(4);
  });

  test('a configuration with zero actions is still applied and shadows the next one', async ({
    seedConfigurations,
    currentTab,
  }) => {
    await seedConfigurations(BACKGROUND.map((c) => (c.id === 'config-prod-console' ? { ...c, actions: [] } : c)));
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);

    await expect(applied(panel)).toContainText('Prod Console Guard');
    await expect(panel.getByTestId('shadowed-item-config-all-prod')).toBeVisible();
  });

  test('storage changes update the shadowed warning', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations(BACKGROUND);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);
    await expect(panel.getByTestId('section-shadowed')).toBeVisible();

    await seedConfigurations(BACKGROUND.map((c) => (c.id === 'config-prod-console' ? { ...c, isActive: false } : c)));
    await expect(applied(panel)).toContainText('All Prod');
    await expect(panel.getByTestId('section-shadowed')).toHaveCount(0);
    await expect(status(panel, 'config-prod-console')).toHaveText('Disabled');
  });

  test('Manage order opens the Management View', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations(BACKGROUND);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);

    await panel.getByTestId('btn-shadowed-manage-config-all-prod').click();
    await expect(panel.getByTestId('view-manage')).toBeVisible();
    await expect(panel.getByTestId('config-card-config-all-prod')).toBeVisible();
  });

  test('Manage order has an accessible name that includes the configuration name', async ({
    seedConfigurations,
    currentTab,
  }) => {
    await seedConfigurations(BACKGROUND);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);

    await expect(panel.getByTestId('btn-shadowed-manage-config-all-prod')).toHaveAttribute(
      'aria-label',
      'Manage order for All Prod',
    );
  });

  test('two shadowed configurations: plural heading, in evaluation order', async ({ seedConfigurations, currentTab }) => {
    const anyApp = config('config-any-app', 'Any App Page', `^http://app\\.labeler\\.test:${BASE_PORT}/\\?`, {
      triggers: [{ type: 'regex', pattern: `^http://app\\.labeler\\.test:${BASE_PORT}/\\?` }],
    });
    await seedConfigurations([...BACKGROUND, anyApp]);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);

    const shadowed = panel.getByTestId('section-shadowed');
    await expect(shadowed).toContainText('⚠ 2 configurations match this page but are hidden');
    const ids = await shadowed
      .locator('[data-testid^="shadowed-item-"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(ids).toEqual(['shadowed-item-config-all-prod', 'shadowed-item-config-any-app']);
    await expect(panel.getByTestId('shadowed-item-config-any-app')).toContainText('#5');
    await expect(panel.getByTestId('shadowed-item-config-any-app')).toContainText('Hidden by #1 Prod Console Guard');
  });

  test('Manage order clears the Management View search so the card is shown and highlighted', async ({
    seedConfigurations,
    currentTab,
  }) => {
    await seedConfigurations(BACKGROUND);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);

    await panel.getByTestId('btn-header-manage').click();
    await panel.getByTestId('search-input').fill('staging');
    await expect(panel.getByTestId('config-card-config-all-prod')).toHaveCount(0);
    await panel.getByTestId('btn-header-home').click();

    await panel.getByTestId('btn-shadowed-manage-config-all-prod').click();
    await expect(panel.getByTestId('view-manage')).toBeVisible();
    await expect(panel.getByTestId('search-input')).toHaveValue('');
    await expect(panel.getByTestId('config-card-config-all-prod')).toBeVisible();
    await expect(panel.getByTestId('config-card-config-all-prod')).toHaveClass(/is-highlighted/);
  });

  test('Manage order for the same configuration again restarts the highlight', async ({
    seedConfigurations,
    currentTab,
  }) => {
    await seedConfigurations(BACKGROUND);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);
    const card = panel.getByTestId('config-card-config-all-prod');

    await panel.getByTestId('btn-shadowed-manage-config-all-prod').click();
    await expect(card).toHaveClass(/is-highlighted/);
    // Leave before the highlight ends (2 s), then ask for the same card again.
    await panel.waitForTimeout(1500);
    await panel.getByTestId('btn-header-home').click();
    await panel.getByTestId('btn-shadowed-manage-config-all-prod').click();
    await expect(card).toHaveClass(/is-highlighted/);
    // The first request would have ended by now; the second one is still running.
    await panel.waitForTimeout(1000);
    await expect(card).toHaveClass(/is-highlighted/);
    await expect(card).not.toHaveClass(/is-highlighted/, { timeout: 3000 });
  });

  test('rows are read-only, open Edit, and Cancel returns here', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations(BACKGROUND);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);

    const section = panel.getByTestId('section-all-configurations');
    await expect(section.locator('[data-testid^="toggle-"], [data-testid^="btn-delete"], [data-testid*="move"]')).toHaveCount(0);

    await panel.getByTestId('all-config-row-config-staging').click();
    await expect(panel.getByTestId('view-add-config')).toBeVisible();
    await expect(panel.getByTestId('input-config-name')).toHaveValue('Staging');
    await panel.getByTestId('btn-cancel').click();
    await expect(panel.getByTestId('view-current-tab')).toBeVisible();
  });

  test('empty state when no configurations are stored', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations([]);
    const { windowId } = await currentTab.openWindow(APP_URL);
    const panel = await currentTab.openSidePanel(windowId);

    await expect(panel.getByTestId('applied-empty')).toBeVisible();
    const section = panel.getByTestId('section-all-configurations');
    await expect(section.getByTestId('empty-state')).toBeVisible();
    await section.getByTestId('btn-empty-add').click();
    await expect(panel.getByTestId('view-add-config')).toBeVisible();
    await panel.getByTestId('btn-cancel').click();
    await expect(panel.getByTestId('view-current-tab')).toBeVisible();
  });
});
