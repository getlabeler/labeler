import { test, expect, BASE_PORT } from './fixtures/extension';

test.describe('Tab Action: Browser Tab Renaming & Tab Color Customizer', () => {
  test('creates a new configuration with tab action, verifies title prefix and colored favicon on target site', async ({
    page,
    context,
    extensionId,
  }) => {
    // 1. Open Extension Popup UI
    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId}/index.html`);
    // The side panel opens on the Current Tab View; this flow starts from Manage.
    await popupPage.click('[data-testid="btn-header-manage"]');

    // Initially empty state
    await expect(popupPage.locator('[data-testid="empty-state"]')).toBeVisible();

    // 2. Click "+ Add" button
    await popupPage.click('[data-testid="btn-header-add"]');
    await expect(popupPage.locator('[data-testid="view-add-config"]')).toBeVisible();

    // 3. Switch Action Type to "Tab"
    const actionTypeSelect = popupPage.locator('[data-testid="select-action-type"]');
    await expect(actionTypeSelect).toBeVisible();
    await actionTypeSelect.selectOption('browser-tab');

    // 4. Verify tab options container is visible
    const tabOptions = popupPage.locator('[data-testid="tab-options"]');
    await expect(tabOptions).toBeVisible();

    // Verify default values
    const textInput = popupPage.locator('[data-testid="input-tab-text"]');
    await expect(textInput).toHaveValue('');

    const modeSelect = popupPage.locator('[data-testid="select-tab-mode"]');
    await expect(modeSelect).toHaveValue('prefix');

    const colorInput = popupPage.locator('[data-testid="input-tab-color"]');
    await expect(colorInput).toHaveValue('#06b6d4');

    const groupTabCheckbox = popupPage.locator('[data-testid="checkbox-group-tab"]');
    await expect(groupTabCheckbox).toBeVisible();
    await expect(groupTabCheckbox).not.toBeChecked();

    // 5. Validation check: attempt to save without tab text
    await popupPage.fill('[data-testid="input-config-name"]', 'Staging Tab Configuration');
    await popupPage.fill('[data-testid="input-config-domain"]', 'app.labeler.test');
    await popupPage.click('[data-testid="btn-save-config"]');

    // Expect validation error
    await expect(popupPage.locator('[data-testid="error-tab-text"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="error-tab-text"]')).toHaveText('Tab text is required');

    // 6. Enter valid tab text and customize options
    await textInput.fill('[STAGING]');
    await modeSelect.selectOption('prefix');
    await colorInput.fill('rgb(16, 185, 129)');

    // Verify live preview updates
    const previewTab = popupPage.locator('[data-testid="preview-tab"]');
    await expect(previewTab).toBeVisible();
    await expect(previewTab.locator('[data-testid="preview-tab-title"]')).toContainText('[STAGING]');

    // 7. Save configuration
    await popupPage.click('[data-testid="btn-save-config"]');

    // 8. Verify redirected to Management view with the configuration card
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();
    const configCard = popupPage.locator('[data-testid^="config-card-"], [data-testid^="config-item-"]');
    await expect(configCard).toHaveCount(1);
    await expect(configCard.locator('[data-testid^="config-name-"]')).toHaveText('Staging Tab Configuration');
    await expect(
      configCard.locator('[data-testid^="config-pattern-"], [data-testid^="config-domain-"]')
    ).toHaveText('app.labeler.test');

    // 9. Navigate to target matching site and verify tab title and colored favicon
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=production`);

    // Title should be prefixed with [STAGING]
    await expect(page).toHaveTitle(/\[STAGING\] Acme Console - Vanilla MPA/);

    // Colored favicon should be injected
    const coloredFavicon = page.locator('link[data-labeler-colored-favicon="true"]');
    await expect(coloredFavicon).toBeAttached();
    await expect(coloredFavicon).toHaveAttribute('data-tab-color', 'rgb(16, 185, 129)');

    // Theme color meta tag should be updated
    const metaTheme = page.locator('meta[name="theme-color"]');
    await expect(metaTheme).toBeAttached();
    await expect(metaTheme).toHaveAttribute('content', 'rgb(16, 185, 129)');

    // 10. Edit configuration to change to replace mode and color
    await popupPage.bringToFront();
    await configCard.click();
    await expect(popupPage.locator('[data-testid="view-add-config"]')).toBeVisible();

    // Verify existing values populated
    await expect(popupPage.locator('[data-testid="select-action-type"]')).toHaveValue('browser-tab');
    await expect(popupPage.locator('[data-testid="input-tab-text"]')).toHaveValue('[STAGING]');
    await expect(popupPage.locator('[data-testid="select-tab-mode"]')).toHaveValue('prefix');
    await expect(popupPage.locator('[data-testid="input-tab-color"]')).toHaveValue('rgb(16, 185, 129)');

    // Change to 'replace' mode and red color, enable tab group
    await popupPage.fill('[data-testid="input-tab-text"]', 'PRODUCTION PORTAL (RESTRICTED)');
    await popupPage.locator('[data-testid="select-tab-mode"]').selectOption('replace');
    await popupPage.fill('[data-testid="input-tab-color"]', '#ef4444');
    await popupPage.locator('[data-testid="checkbox-group-tab"]').check();
    await expect(popupPage.locator('[data-testid="preview-tab-group-pill"]')).toBeVisible();

    // Update configuration
    await popupPage.click('[data-testid="btn-save-config"]');
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();

    // 11. Return to target site and assert updated title and favicon color
    await page.bringToFront();
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=production`);

    // Title replaced completely
    await expect(page).toHaveTitle('PRODUCTION PORTAL (RESTRICTED)');

    // Favicon updated with new color
    await expect(page.locator('link[data-labeler-colored-favicon="true"]')).toHaveAttribute(
      'data-tab-color',
      '#ef4444'
    );

    // 12. Disable configuration and verify reversion of title and removal of colored favicon
    await popupPage.bringToFront();
    const toggleActiveBtn = popupPage.locator('[data-testid^="toggle-active-"]').first();
    await toggleActiveBtn.click();

    // Return to site and assert original title restored and colored favicon removed
    await page.bringToFront();
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=production`);
    await expect(page).toHaveTitle('Acme Console - Vanilla MPA');
    await expect(page.locator('link[data-labeler-colored-favicon="true"]')).toHaveCount(0);

    await popupPage.close();
  });
});
