import { test, expect, BASE_PORT } from './fixtures/extension';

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
    await expect(item0.locator('[data-testid="action-type-badge-0"]')).toContainText('page_border');

    const item1 = popupPage.locator('[data-testid="action-item-1"]');
    await expect(item1).toBeVisible();
    await expect(item1.locator('[data-testid="action-type-badge-1"]')).toContainText('banner');

    // Save configuration
    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();

    // Verify saved configuration in storage
    const stored = await popupPage.evaluate(() => {
      return new Promise<any[]>((resolve) => {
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

    // Click "btn-edit-action-1"
    await popupPage.click('[data-testid="btn-edit-action-1"]');
    await expect(popupPage.locator('[data-testid="input-banner-text"]')).toHaveValue('OLD TEXT');

    // Update banner text
    await popupPage.fill('[data-testid="input-banner-text"]', 'NEW PRODUCTION TEXT');
    await popupPage.click('[data-testid="btn-save-action"]');

    // Save configuration
    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();

    // Verify storage
    const stored = await popupPage.evaluate(() => {
      return new Promise<any[]>((resolve) => {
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

  test('Scenario 3: Reorder actions shifts JSON array order', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'config-reorder',
        name: 'Reorder Test',
        isActive: true,
        triggers: [{ type: 'domain', pattern: 'staging.app.net', matchType: 'exact' }],
        extractions: [],
        transformations: [],
        actions: [
          { type: 'page_border', color: '#FF0000' },
          { type: 'banner', position: 'top', color: '#0000FF', content: 'BANNER' },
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

    // Reorder action 0 to action 1 via drag and drop
    await popupPage.evaluate(() => {
      const src = document.querySelector('[data-testid="action-item-0"]');
      const tgt = document.querySelector('[data-testid="action-item-1"]');
      if (!src || !tgt) throw new Error('Elements not found');
      const dt = new DataTransfer();
      src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
      tgt.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      tgt.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      src.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: dt }));
    });

    // Verify items in UI
    await expect(popupPage.locator('[data-testid="action-type-badge-0"]')).toContainText('banner');
    await expect(popupPage.locator('[data-testid="action-type-badge-1"]')).toContainText('page_border');
    await expect(popupPage.locator('[data-testid="action-type-badge-2"]')).toContainText('tab_title');

    // Save
    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();

    const stored = await popupPage.evaluate(() => {
      return new Promise<any[]>((resolve) => {
        chrome.storage.local.get('configurations', (res) => {
          resolve(res.configurations || []);
        });
      });
    });

    expect(stored[0].actions[0].type).toBe('banner');
    expect(stored[0].actions[1].type).toBe('page_border');
    expect(stored[0].actions[2].type).toBe('tab_title');
  });

  test('Scenario 3b: Drag handle is rendered on actions and reorders via drag and drop', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'config-drag-drop',
        name: 'Drag Drop Reorder Test',
        isActive: true,
        triggers: [{ type: 'domain', pattern: 'staging.app.net', matchType: 'exact' }],
        extractions: [],
        transformations: [],
        actions: [
          { type: 'page_border', color: '#FF0000' },
          { type: 'banner', position: 'top', color: '#0000FF', content: 'BANNER' },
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

    // Verify drag handles exist on each action item
    await expect(popupPage.locator('[data-testid="action-drag-handle-0"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="action-drag-handle-1"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="action-drag-handle-2"]')).toBeVisible();

    // Drag item 0 to item 1 via drag handle
    await popupPage.evaluate(() => {
      const src = document.querySelector('[data-testid="action-item-0"]');
      const tgt = document.querySelector('[data-testid="action-item-1"]');
      if (!src || !tgt) throw new Error('Elements not found');
      const dt = new DataTransfer();
      src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
      tgt.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      tgt.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      src.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: dt }));
    });

    // Verify reordered in UI
    await expect(popupPage.locator('[data-testid="action-type-badge-0"]')).toContainText('banner');
    await expect(popupPage.locator('[data-testid="action-type-badge-1"]')).toContainText('page_border');

    // Save
    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();

    const stored = await popupPage.evaluate(() => {
      return new Promise<any[]>((resolve) => {
        chrome.storage.local.get('configurations', (res) => {
          resolve(res.configurations || []);
        });
      });
    });

    expect(stored[0].actions[0].type).toBe('banner');
    expect(stored[0].actions[1].type).toBe('page_border');
    expect(stored[0].actions[2].type).toBe('tab_title');
  });

  test('Scenario 4: Drag handle is present and up/down arrows are removed', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'config-boundaries',
        name: 'Boundaries Test',
        isActive: true,
        triggers: [{ type: 'domain', pattern: 'staging.app.net', matchType: 'exact' }],
        extractions: [],
        transformations: [],
        actions: [
          { type: 'page_border', color: '#FF0000' },
          { type: 'banner', color: '#0000FF', content: 'BANNER' },
        ],
      },
    ]);

    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId}/index.html`);
    // The side panel opens on the Current Tab View; this flow starts from Manage.
    await popupPage.click('[data-testid="btn-header-manage"]');
    await popupPage.click('[data-testid^="config-card-"]');
    await expect(popupPage.locator('[data-testid="view-add-config"]')).toBeVisible();

    // Verify drag handles exist on each action item
    await expect(popupPage.locator('[data-testid="action-drag-handle-0"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="action-drag-handle-1"]')).toBeVisible();

    // Verify up/down buttons are removed
    await expect(popupPage.locator('[data-testid="btn-move-up-action-0"]')).toHaveCount(0);
    await expect(popupPage.locator('[data-testid="btn-move-down-action-0"]')).toHaveCount(0);
    await expect(popupPage.locator('[data-testid="btn-move-up-action-1"]')).toHaveCount(0);
    await expect(popupPage.locator('[data-testid="btn-move-down-action-1"]')).toHaveCount(0);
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
    await popupPage.click('[data-testid="btn-delete-action-1"]');

    // List now has 2 actions
    await expect(popupPage.locator('[data-testid="action-type-badge-0"]')).toContainText('page_border');
    await expect(popupPage.locator('[data-testid="action-type-badge-1"]')).toContainText('tab_title');

    // Save
    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();

    const stored = await popupPage.evaluate(() => {
      return new Promise<any[]>((resolve) => {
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
});
