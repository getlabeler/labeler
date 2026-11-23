import { test, expect, BASE_PORT } from './fixtures/extension';

test.describe('Banner Action: Top and Bottom Styled Banners', () => {
  test('configures a custom bottom banner with height, colors, font, and opacity, verifies site injection', async ({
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

    // 3. Switch Action Type to "Banner"
    const actionTypeSelect = popupPage.locator('[data-testid="select-action-type"]');
    await expect(actionTypeSelect).toBeVisible();
    await actionTypeSelect.selectOption('banner');

    // 4. Verify banner options container is visible
    const bannerOptions = popupPage.locator('[data-testid="banner-options"]');
    await expect(bannerOptions).toBeVisible();

    // Verify defaults
    const positionSelect = popupPage.locator('[data-testid="select-banner-position"]');
    await expect(positionSelect).toHaveValue('top');

    const textInput = popupPage.locator('[data-testid="input-banner-text"]');
    await expect(textInput).toHaveValue('');

    const heightInput = popupPage.locator('[data-testid="input-banner-height"]');
    await expect(heightInput).toHaveValue('36');

    const opacityInput = popupPage.locator('[data-testid="input-banner-opacity"]');
    await expect(opacityInput).toHaveValue('100');

    const fontSelect = popupPage.locator('[data-testid="select-banner-font"]');
    await expect(fontSelect).toHaveValue('sans-serif');

    // 5. Validation check: attempt to save without banner text
    await popupPage.fill('[data-testid="input-config-name"]', 'Staging Portal Banner');
    await popupPage.fill('[data-testid="input-config-domain"]', 'app.labeler.test');
    await popupPage.click('[data-testid="btn-save-config"]');

    // Expect validation error
    await expect(popupPage.locator('[data-testid="error-banner-text"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="error-banner-text"]')).toHaveText('Banner text is required');

    // 6. Provide valid user text and customize options
    await textInput.fill('STAGING RUNTIME (INTERNAL ONLY)');

    // Select bottom position
    await positionSelect.selectOption('bottom');

    // Set height to 44px
    await heightInput.fill('44');

    // Set background color to rgb(37, 99, 235) / #2563eb
    const bgColorInput = popupPage.locator('[data-testid="input-banner-color"]');
    await bgColorInput.fill('rgb(37, 99, 235)');

    // Set opacity to 90%
    await opacityInput.fill('90');

    // Set text color to rgb(254, 240, 138) / #fef08a
    const textColorInput = popupPage.locator('[data-testid="input-banner-text-color"]');
    await textColorInput.fill('rgb(254, 240, 138)');

    // Set font to monospace
    await fontSelect.selectOption('monospace');

    // Verify preview frame updates
    const previewBanner = popupPage.locator('[data-testid="preview-banner"]');
    await expect(previewBanner).toBeVisible();
    await expect(previewBanner).toContainText('STAGING RUNTIME (INTERNAL ONLY)');

    // 7. Save configuration
    await popupPage.click('[data-testid="btn-save-config"]');

    // 8. Verify redirected to Management view with the configuration card
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();
    const configCard = popupPage.locator('[data-testid^="config-card-"], [data-testid^="config-item-"]');
    await expect(configCard).toHaveCount(1);
    await expect(configCard.locator('[data-testid^="config-name-"]')).toHaveText('Staging Portal Banner');
    await expect(
      configCard.locator('[data-testid^="config-pattern-"], [data-testid^="config-domain-"]')
    ).toHaveText('app.labeler.test');

    // 9. Navigate to target site and assert rendered bottom banner
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=production`);
    await expect(page.locator('h1')).toHaveText('Acme Console (Vanilla MPA)');

    // Assert bottom banner is rendered
    const bannerIndicator = page.locator('[data-testid="indicator-banner-bottom"]');
    await expect(bannerIndicator).toBeVisible();
    await expect(bannerIndicator).toHaveText('STAGING RUNTIME (INTERNAL ONLY)');

    // Verify computed styles
    const styles = await bannerIndicator.evaluate((el) => {
      const computed = window.getComputedStyle(el);
      return {
        backgroundColor: computed.backgroundColor,
        color: computed.color,
        height: computed.height,
        opacity: computed.opacity,
        fontFamily: computed.fontFamily,
      };
    });

    expect(styles.backgroundColor).toMatch(/rgb\(37,\s*99,\s*235\)/i);
    expect(styles.color).toMatch(/rgb\(254,\s*240,\s*138\)/i);
    expect(styles.height).toBe('44px');
    expect(Number.parseFloat(styles.opacity)).toBeCloseTo(0.9, 1);
    expect(styles.fontFamily.toLowerCase()).toContain('monospace');

    // 10. Delete configuration and verify banner cleans up
    await popupPage.bringToFront();
    const directDeleteBtn = popupPage.locator('[data-testid^="btn-delete-"]');
    if ((await directDeleteBtn.count()) > 0 && (await directDeleteBtn.first().isVisible())) {
      await directDeleteBtn.first().click();
    } else {
      const menuTrigger = popupPage.locator('[data-testid^="menu-trigger-"]').first();
      await menuTrigger.click();
      const deleteMenuItem = popupPage
        .locator('[data-testid="menu-item-delete"], button:has-text("Delete")')
        .first();
      await deleteMenuItem.click();
    }

    const confirmBtn = popupPage.locator('[data-testid="btn-confirm-delete"]');
    if ((await confirmBtn.count()) > 0 && (await confirmBtn.first().isVisible())) {
      await confirmBtn.first().click();
    }

    await expect(popupPage.locator('[data-testid="empty-state"]')).toBeVisible();

    // 11. Refresh matching site and verify banner is gone
    await page.bringToFront();
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=production`);
    await expect(page.locator('[data-testid="indicator-banner-bottom"]')).toHaveCount(0);

    await popupPage.close();
  });
});
