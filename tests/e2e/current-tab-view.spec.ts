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

  test('shows the empty state on a chrome:// page without errors', async ({ seedConfigurations, currentTab }) => {
    await seedConfigurations(CONFIGS);
    const { windowId } = await currentTab.openWindow('chrome://version/');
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
