import type { BrowserContext, Page } from '@playwright/test';
import { test, expect, BASE_PORT } from './fixtures/extension';

type StoredAction = { type: string; content?: string; text?: string };
type StoredConfig = { name: string; actions: StoredAction[] };

/** Opens the action card's edit-icon menu, then clicks one of its items. */
const pickActionMenuItem = async (page: Page, item: 'edit' | 'clone' | 'toggle' | 'delete', index: number) => {
  await page.click(`[data-testid="btn-action-menu-${index}"]`);
  await page.click(`[data-testid="btn-${item}-action-${index}"]`);
};

test.describe('Specification 06.1: Multiple Actions Configuration & Ordering', () => {
  test('Scenario 1: Add multiple actions when creating a new configuration', async ({
    context,
    extensionId,
  }) => {
    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId}/index.html`);
    // The side panel opens on the Current Tab View; this flow starts from Manage.
    await popupPage.click('[data-testid="btn-header-manage"]');

    // Click "+ Add" button
    await popupPage.click('[data-testid="btn-header-add"]');
    await expect(popupPage.locator('[data-testid="view-add-config"]')).toBeVisible();

    // Enter Name and Domain
    await popupPage.fill('[data-testid="input-config-name"]', 'Staging Environment');
    await popupPage.fill('[data-testid="input-config-domain"]', 'staging.app.net');

    // Click "+ Add Action"
    await popupPage.click('[data-testid="btn-add-action"]');
    await popupPage.selectOption('[data-testid="select-action-type"]', 'page_border');
    await popupPage.fill('[data-testid="input-outline-color"]', '#FF0000');
    await popupPage.fill('[data-testid="input-outline-thickness"]', '4');
    await popupPage.click('[data-testid="btn-save-action"]');

    // Click "+ Add Action" again
    await popupPage.click('[data-testid="btn-add-action"]');
    await popupPage.selectOption('[data-testid="select-action-type"]', 'banner');
    await popupPage.selectOption('[data-testid="select-banner-position"]', 'top');
    await popupPage.fill('[data-testid="input-banner-text"]', 'STAGING');
    await popupPage.click('[data-testid="btn-save-action"]');

    // Verify 2 actions displayed in list
    const actionList = popupPage.locator('[data-testid="section-actions-list"]');
    await expect(actionList).toBeVisible();

    const item0 = popupPage.locator('[data-testid="action-item-0"]');
    await expect(item0).toBeVisible();
    await expect(item0.locator('[data-testid="action-type-badge-0"]')).toContainText('Page Border');

    const item1 = popupPage.locator('[data-testid="action-item-1"]');
    await expect(item1).toBeVisible();
    await expect(item1.locator('[data-testid="action-type-badge-1"]')).toContainText('Top Banner');

    // Save configuration
    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();

    // Verify saved configuration in storage
    const stored = await popupPage.evaluate(() => {
      return new Promise<StoredConfig[]>((resolve) => {
        chrome.storage.local.get('configurations', (res) => {
          resolve(res.configurations || []);
        });
      });
    });

    expect(stored.length).toBe(1);
    expect(stored[0].actions.length).toBe(2);
    expect(stored[0].actions[0].type).toBe('page_border');
    expect(stored[0].actions[1].type).toBe('banner');
    expect(stored[0].actions[1].text || stored[0].actions[1].content).toBe('STAGING');
  });

  test('Scenario 2: Edit an existing action in a configuration', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'config-prod-guard',
        name: 'Prod Guard',
        isActive: true,
        triggers: [{ type: 'domain', pattern: 'staging.app.net', matchType: 'exact' }],
        extractions: [],
        transformations: [],
        actions: [
          { type: 'page_border', color: '#FF0000', width: '4px' },
          { type: 'banner', position: 'top', color: '#FF0000', content: 'OLD TEXT', text: 'OLD TEXT' },
        ],
      },
    ]);

    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId}/index.html`);
    // The side panel opens on the Current Tab View; this flow starts from Manage.
    await popupPage.click('[data-testid="btn-header-manage"]');

    // Click on config card to edit
    const card = popupPage.locator('[data-testid^="config-card-"]');
    await card.click();
    await expect(popupPage.locator('[data-testid="view-add-config"]')).toBeVisible();

    // Open the edit-icon menu of action 1 and click Edit
    await pickActionMenuItem(popupPage, 'edit', 1);
    await expect(popupPage.locator('[data-testid="input-banner-text"]')).toHaveValue('OLD TEXT');

    // Update banner text
    await popupPage.fill('[data-testid="input-banner-text"]', 'NEW PRODUCTION TEXT');
    await popupPage.click('[data-testid="btn-save-action"]');

    // Save configuration
    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();

    // Verify storage
    const stored = await popupPage.evaluate(() => {
      return new Promise<StoredConfig[]>((resolve) => {
        chrome.storage.local.get('configurations', (res) => {
          resolve(res.configurations || []);
        });
      });
    });

    expect(stored[0].actions.length).toBe(2);
    expect(stored[0].actions[0].type).toBe('page_border');
    expect(stored[0].actions[1].type).toBe('banner');
    expect(stored[0].actions[1].content || stored[0].actions[1].text).toBe('NEW PRODUCTION TEXT');
  });

  const threeActions = [
    { type: 'page_border', color: '#FF0000' },
    { type: 'banner', position: 'top', color: '#0000FF', content: 'BANNER' },
    { type: 'tab_title', mode: 'prefix', text: '[PROD] ', color: '#00FF00' },
  ];

  const seedAndEdit = async (
    { context, extensionId, seedConfigurations }: { context: BrowserContext; extensionId: string; seedConfigurations: (configs: unknown[]) => Promise<void> },
    actions: object[],
  ) => {
    await seedConfigurations([
      {
        id: 'config-reorder',
        name: 'Reorder Test',
        isActive: true,
        triggers: [{ type: 'domain', pattern: 'staging.app.net', matchType: 'exact' }],
        extractions: [],
        transformations: [],
        actions,
      },
    ]);
    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId}/index.html`);
    // The side panel opens on the Current Tab View; this flow starts from Manage.
    await popupPage.click('[data-testid="btn-header-manage"]');
    await popupPage.click('[data-testid^="config-card-"]');
    await expect(popupPage.locator('[data-testid="view-add-config"]')).toBeVisible();
    return popupPage;
  };

  const storedConfigs = (page: Page) =>
    page.evaluate(
      () =>
        new Promise<StoredConfig[]>((resolve) => {
          chrome.storage.local.get('configurations', (res) => resolve(res.configurations || []));
        }),
    );

  test('Scenario 3: Reorder actions shifts JSON array order', async ({ context, extensionId, seedConfigurations }) => {
    const popupPage = await seedAndEdit({ context, extensionId, seedConfigurations }, threeActions);

    await popupPage.click('[data-testid="action-drag-handle-0"]');
    await popupPage.click('[data-testid="btn-move-down-action-0"]');
    await expect(popupPage.locator('[data-testid="action-reorder-status"]')).toContainText(
      'moved to position 2 of 3',
    );
    await popupPage.keyboard.press('Enter');
    await expect(popupPage.locator('[data-testid="action-reorder-status"]')).toContainText(
      'Dropped Action #1 Page Border at position 2 of 3',
    );

    await expect(popupPage.locator('[data-testid="action-type-badge-0"]')).toContainText('Top Banner');
    await expect(popupPage.locator('[data-testid="action-type-badge-1"]')).toContainText('Page Border');
    await expect(popupPage.locator('[data-testid="action-type-badge-2"]')).toContainText('Tab Title');
    await expect(popupPage.locator('[data-testid="btn-action-menu-1"]')).toHaveAttribute('aria-label', 'Action 2 menu');
    // Focus follows the moved action.
    await expect(popupPage.locator('[data-testid="action-drag-handle-1"]')).toBeFocused();

    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();

    const stored = await storedConfigs(popupPage);
    expect(stored[0].actions.map((a) => a.type)).toEqual(['banner', 'page_border', 'tab_title']);
  });

  test('Scenario 3b: Only the grip starts a drag, and a drop reorders the actions', async ({ context, extensionId, seedConfigurations }) => {
    const popupPage = await seedAndEdit({ context, extensionId, seedConfigurations }, threeActions);

    for (const index of [0, 1, 2]) {
      await expect(popupPage.locator(`[data-testid="action-drag-handle-${index}"]`)).toBeVisible();
      await expect(popupPage.locator(`[data-testid="action-item-${index}"]`)).not.toHaveAttribute('draggable', /.*/);
    }

    // Drag the grip of action 0 below action 1.
    await popupPage.evaluate(() => {
      const grip = document.querySelector('[data-testid="action-drag-handle-0"]');
      const row = document.querySelector('[data-testid="action-row-1"]');
      if (!grip || !row) throw new Error('Elements not found');
      const rect = row.getBoundingClientRect();
      const dt = new DataTransfer();
      const at = { bubbles: true, cancelable: true, dataTransfer: dt, clientY: rect.bottom - 2 };
      grip.dispatchEvent(new DragEvent('dragstart', at));
      row.dispatchEvent(new DragEvent('dragover', at));
      row.dispatchEvent(new DragEvent('drop', at));
      grip.dispatchEvent(new DragEvent('dragend', at));
    });

    await expect(popupPage.locator('[data-testid="action-type-badge-0"]')).toContainText('Top Banner');
    await expect(popupPage.locator('[data-testid="action-type-badge-1"]')).toContainText('Page Border');

    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();
    const stored = await storedConfigs(popupPage);
    expect(stored[0].actions.map((a) => a.type)).toEqual(['banner', 'page_border', 'tab_title']);
  });

  test('Scenario 4: Reorder controls follow the Reorderable List pattern', async ({ context, extensionId, seedConfigurations }) => {
    const popupPage = await seedAndEdit({ context, extensionId, seedConfigurations }, threeActions.slice(0, 2));

    await expect(popupPage.locator('[data-testid="action-drag-handle-0"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="action-drag-handle-1"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid^="btn-move-up-action-"]')).toHaveCount(0);
    await expect(popupPage.locator('[data-testid^="btn-move-down-action-"]')).toHaveCount(0);

    await popupPage.click('[data-testid="action-drag-handle-0"]');
    await expect(popupPage.locator('[data-testid="btn-move-up-action-0"]')).toBeDisabled();
    await expect(popupPage.locator('[data-testid="btn-move-down-action-0"]')).toBeEnabled();
    await expect(popupPage.locator('[data-testid="action-reorder-status"]')).toContainText(
      'Lifted Action #1 Page Border, position 1 of 2',
    );

    await popupPage.keyboard.press('Escape');
    await expect(popupPage.locator('[data-testid^="btn-move-up-action-"]')).toHaveCount(0);
    await popupPage.click('[data-testid="action-drag-handle-1"]');
    await expect(popupPage.locator('[data-testid="btn-move-up-action-1"]')).toBeEnabled();
    await expect(popupPage.locator('[data-testid="btn-move-down-action-1"]')).toBeDisabled();
  });

  test('Scenario 4d: Lifting a second action starts from the order the first drop produced', async ({ context, extensionId, seedConfigurations }) => {
    const popupPage = await seedAndEdit({ context, extensionId, seedConfigurations }, threeActions);
    const status = popupPage.locator('[data-testid="action-reorder-status"]');

    // Lift the page border (action 0) and move it down; then lift the banner, shown first.
    await popupPage.click('[data-testid="action-drag-handle-0"]');
    await popupPage.keyboard.press('ArrowDown');
    await popupPage.click('[data-testid="action-drag-handle-1"]');

    // The first drop is applied and the list is re-indexed: the banner is now action 0.
    await expect(popupPage.locator('[data-testid="action-type-badge-0"]')).toContainText('Top Banner');
    await expect(popupPage.locator('[data-testid="action-type-badge-1"]')).toContainText('Page Border');
    await expect(popupPage.locator('[data-testid="action-type-badge-2"]')).toContainText('Tab Title');
    await expect(popupPage.locator('[data-testid="action-row-0"]')).toHaveClass(/is-lifted/);
    await expect(popupPage.locator('.reorderable-row.is-lifted')).toHaveCount(1);
    await expect(status).toHaveText('Lifted Action #1 Top Banner, position 1 of 3');
    await expect(popupPage.locator('[data-testid="action-drag-handle-0"]')).toBeFocused();

    // Move the banner to the end and drop it.
    await popupPage.keyboard.press('End');
    await popupPage.keyboard.press('Enter');
    await expect(popupPage.locator('[data-testid="action-type-badge-0"]')).toContainText('Page Border');
    await expect(popupPage.locator('[data-testid="action-type-badge-1"]')).toContainText('Tab Title');
    await expect(popupPage.locator('[data-testid="action-type-badge-2"]')).toContainText('Top Banner');

    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();
    const stored = await storedConfigs(popupPage);
    expect(stored[0].actions.map((a) => a.type)).toEqual(['page_border', 'tab_title', 'banner']);
  });

  test('Scenario 4b: Reordering actions does not save until the configuration is saved', async ({ context, extensionId, seedConfigurations }) => {
    const popupPage = await seedAndEdit({ context, extensionId, seedConfigurations }, threeActions.slice(0, 2));

    await popupPage.click('[data-testid="action-drag-handle-0"]');
    await popupPage.keyboard.press('ArrowDown');
    await popupPage.keyboard.press('Enter');
    await expect(popupPage.locator('[data-testid="action-type-badge-0"]')).toContainText('Top Banner');

    let stored = await storedConfigs(popupPage);
    expect(stored[0].actions.map((a) => a.type)).toEqual(['page_border', 'banner']);

    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();
    stored = await storedConfigs(popupPage);
    expect(stored[0].actions.map((a) => a.type)).toEqual(['banner', 'page_border']);
  });

  test('Scenario 4c: Unsaved edits to other fields and an open action editor survive a reorder', async ({ context, extensionId, seedConfigurations }) => {
    const popupPage = await seedAndEdit({ context, extensionId, seedConfigurations }, threeActions);

    await popupPage.fill('[data-testid="input-config-name"]', 'Renamed Before Reorder');
    await pickActionMenuItem(popupPage, 'edit', 1);
    await popupPage.fill('[data-testid="input-banner-text"]', 'EDITED WHILE REORDERING');

    // Move the page border (action 0) below the banner that is being edited.
    await popupPage.click('[data-testid="action-drag-handle-0"]');
    await popupPage.keyboard.press('ArrowDown');
    await popupPage.keyboard.press('Enter');

    await expect(popupPage.locator('[data-testid="input-config-name"]')).toHaveValue('Renamed Before Reorder');
    // The open editor stays on the banner, which is now action 0.
    await expect(popupPage.locator('[data-testid="input-banner-text"]')).toHaveValue('EDITED WHILE REORDERING');
    await expect(popupPage.locator('[data-testid="action-type-badge-1"]')).toContainText('Page Border');
    await popupPage.click('[data-testid="btn-save-action"]');
    await expect(popupPage.locator('[data-testid="action-type-badge-0"]')).toContainText('Top Banner');

    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();
    const stored = await storedConfigs(popupPage);
    expect(stored[0].name).toBe('Renamed Before Reorder');
    expect(stored[0].actions.map((a) => a.type)).toEqual(['banner', 'page_border', 'tab_title']);
    expect(stored[0].actions[0].content ?? stored[0].actions[0].text).toBe('EDITED WHILE REORDERING');
  });

  test('Scenario 5: Delete a single action from multiple configured actions', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'config-delete',
        name: 'Delete Action Test',
        isActive: true,
        triggers: [{ type: 'domain', pattern: 'staging.app.net', matchType: 'exact' }],
        extractions: [],
        transformations: [],
        actions: [
          { type: 'page_border', color: '#FF0000' },
          { type: 'banner', position: 'top', content: 'BANNER' },
          { type: 'tab_title', mode: 'prefix', text: '[PROD] ' },
        ],
      },
    ]);

    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId}/index.html`);
    // The side panel opens on the Current Tab View; this flow starts from Manage.
    await popupPage.click('[data-testid="btn-header-manage"]');
    await popupPage.click('[data-testid^="config-card-"]');
    await expect(popupPage.locator('[data-testid="view-add-config"]')).toBeVisible();

    // Delete action 1 (banner)
    await pickActionMenuItem(popupPage, 'delete', 1);

    // List now has 2 actions
    await expect(popupPage.locator('[data-testid="action-type-badge-0"]')).toContainText('Page Border');
    await expect(popupPage.locator('[data-testid="action-type-badge-1"]')).toContainText('Tab Title');

    // Save
    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();

    const stored = await popupPage.evaluate(() => {
      return new Promise<StoredConfig[]>((resolve) => {
        chrome.storage.local.get('configurations', (res) => {
          resolve(res.configurations || []);
        });
      });
    });

    expect(stored[0].actions.length).toBe(2);
    expect(stored[0].actions[0].type).toBe('page_border');
    expect(stored[0].actions[1].type).toBe('tab_title');
  });

  test('Scenario 6 & 7: Multiple actions execute concurrently and sequential tab titles on matched site', async ({
    page,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'config-multi-site',
        name: 'Production Database Admin',
        isActive: true,
        triggers: [{ type: 'domain', pattern: 'app.labeler.test', matchType: 'exact' }],
        extractions: [],
        transformations: [],
        actions: [
          {
            type: 'page_border',
            color: '#D32F2F',
            width: '4px',
          },
          {
            type: 'banner',
            position: 'top',
            color: '#D32F2F',
            textColor: '#FFFFFF',
            content: 'CRITICAL: PRODUCTION DATABASE ACCESS',
          },
          {
            type: 'tab_title',
            mode: 'prefix',
            text: '[PROD] ',
          },
          {
            type: 'tab_title',
            mode: 'suffix',
            text: ' - CLUSTER',
          },
        ],
      },
    ]);

    // Navigate to target site
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=production`);

    // Verify border indicator is in DOM
    const border = page.locator('[data-testid="indicator-border"]');
    await expect(border).toBeVisible();

    // Verify top banner indicator is in DOM
    const banner = page.locator('[data-testid="indicator-banner-top"]');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('CRITICAL: PRODUCTION DATABASE ACCESS');

    // Verify sequential tab title: [PROD] Acme Console - Vanilla MPA - CLUSTER
    await expect(page).toHaveTitle(/\[PROD\] Acme Console - Vanilla MPA - CLUSTER/);
  });
  test('Scenario 2b: Save Configuration appends a new action left open in the editor', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    const popupPage = await seedAndEdit({ context, extensionId, seedConfigurations }, [threeActions[0]]);

    // Open the editor for a NEW action and save the configuration without "Add Action".
    await popupPage.click('[data-testid="btn-add-action"]');
    await popupPage.selectOption('[data-testid="select-action-type"]', 'banner');
    await popupPage.fill('[data-testid="input-banner-text"]', 'PRODUCTION');
    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();

    const stored = await storedConfigs(popupPage);
    expect(stored[0].actions.map((a) => a.type)).toEqual(['page_border', 'banner']);
    expect(stored[0].actions[1].content || stored[0].actions[1].text).toBe('PRODUCTION');
  });

  test('Scenario 2d: Save Configuration does not drop an invalid action in the open editor', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    const popupPage = await seedAndEdit({ context, extensionId, seedConfigurations }, [
      { type: 'page_border', color: '#FF0000', width: '4px' },
      { type: 'banner', position: 'top', color: '#FF0000', content: 'OLD TEXT', text: 'OLD TEXT' },
    ]);

    await pickActionMenuItem(popupPage, 'edit', 1);
    await popupPage.fill('[data-testid="input-banner-text"]', '');
    await popupPage.click('[data-testid="btn-save-config"]');

    await expect(popupPage.locator('[data-testid="view-add-config"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="error-banner-text"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="error-config-general"]')).toHaveText(
      'Fix the open action before you save: Banner text is required',
    );
    let stored = await storedConfigs(popupPage);
    expect(stored[0].actions[1].content || stored[0].actions[1].text).toBe('OLD TEXT');

    // After the user fixes the field, Save works.
    await popupPage.fill('[data-testid="input-banner-text"]', 'NEW TEXT');
    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();
    stored = await storedConfigs(popupPage);
    expect(stored[0].actions).toHaveLength(2);
    expect(stored[0].actions[1].content || stored[0].actions[1].text).toBe('NEW TEXT');
  });

  test('Scenario 2e: Save Configuration does not drop an invalid new action', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    const popupPage = await seedAndEdit({ context, extensionId, seedConfigurations }, [threeActions[0]]);

    await popupPage.click('[data-testid="btn-add-action"]');
    await popupPage.selectOption('[data-testid="select-action-type"]', 'tab_title');
    await popupPage.click('[data-testid="btn-save-config"]');

    await expect(popupPage.locator('[data-testid="view-add-config"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="error-tab-text"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="error-config-general"]')).toBeVisible();
    const stored = await storedConfigs(popupPage);
    expect(stored[0].actions).toHaveLength(1);
  });

  test('Scenario 2c: Editing a corner badge keeps its own text and colours, not the banner editor values', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    const popupPage = await seedAndEdit({ context, extensionId, seedConfigurations }, [
      { type: 'banner', position: 'top', color: '#0000FF', textColor: '#000000', content: 'BANNER' },
      { type: 'corner_badge', corner: 'bottom-left', text: 'UAT', color: '#F57C00', textColor: '#123456' },
    ]);

    // Opening the banner editor first loads the banner fields into the form.
    await pickActionMenuItem(popupPage, 'edit', 0);
    await expect(popupPage.locator('[data-testid="input-banner-text"]')).toHaveValue('BANNER');
    await pickActionMenuItem(popupPage, 'edit', 1);
    await expect(popupPage.locator('[data-testid="input-badge-text"]')).toHaveValue('UAT');
    await expect(popupPage.locator('[data-testid="input-badge-color"]')).toHaveValue('#F57C00');
    await expect(popupPage.locator('[data-testid="input-banner-text"]')).toHaveCount(0);
    await popupPage.click('[data-testid="btn-save-action"]');
    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();

    const stored = (await storedConfigs(popupPage)) as unknown as Array<{
      actions: Array<Record<string, string>>;
    }>;
    expect(stored[0].actions[1]).toMatchObject({
      type: 'corner_badge',
      text: 'UAT',
      color: '#F57C00',
      textColor: '#123456',
    });
  });
});
