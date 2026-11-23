import { test, expect, BASE_PORT } from './fixtures/extension';

test.describe('Minimum Viable Delivery: Configuration Management & Page Outline Action', () => {
  test('configures page outline action in popup UI, verifies management list, and asserts custom styled border on target site', async ({
    page,
    context,
    extensionId,
  }) => {
    // 1. Open Extension Popup UI
    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId}/index.html`);
    // The side panel opens on the Current Tab View; this flow starts from Manage.
    await popupPage.click('[data-testid="btn-header-manage"]');

    // Initially, empty state should be displayed (no mocks)
    await expect(popupPage.locator('[data-testid="empty-state"]')).toBeVisible();

    // 2. Click "+ Add" button in header
    await popupPage.click('[data-testid="btn-header-add"]');
    await expect(popupPage.locator('[data-testid="view-add-config"]')).toBeVisible();

    // 3. Verify Stage summaries (if present)
    const extractionsSummary = popupPage.locator('[data-testid="section-extractions-summary"]');
    if (await extractionsSummary.isVisible()) {
      await expect(extractionsSummary).toContainText('0 Configured');
    }
    const transformationsSummary = popupPage.locator('[data-testid="section-transformations-summary"]');
    if (await transformationsSummary.isVisible()) {
      await expect(transformationsSummary).toContainText('0 Configured');
    }

    // 4. Verify Stage 4 Action dropdown and options
    // Stage 4 Action has a drop-down for action type ([data-testid="select-action-type"]).
    // Right now, "Page Outline" (page_outline or page_border) is the only option and is selected.
    const actionTypeSelect = popupPage.locator('[data-testid="select-action-type"]');
    await expect(actionTypeSelect).toBeVisible();

    const isSelect = await actionTypeSelect.evaluate((el) => el.tagName.toLowerCase() === 'select');
    if (isSelect) {
      const selectedValue = await actionTypeSelect.inputValue();
      expect(selectedValue).toMatch(/page_outline|page_border/i);
    } else {
      await expect(actionTypeSelect).toContainText(/Page Outline/i);
    }

    // Verify configuration options for outline:
    // a) Thickness specified in pixels: [data-testid="input-outline-thickness"] (e.g. defaults to 4)
    const thicknessInput = popupPage.locator('[data-testid="input-outline-thickness"]');
    await expect(thicknessInput).toBeVisible();

    // b) Color specified in RGB: [data-testid="input-outline-color"], along with color picker wheel [data-testid="input-outline-color-picker"]
    const colorInput = popupPage.locator('[data-testid="input-outline-color"]');
    await expect(colorInput).toBeVisible();

    const colorPicker = popupPage.locator('[data-testid="input-outline-color-picker"]');
    await expect(colorPicker).toBeVisible();

    // c) Opacity defaulting to 100%: [data-testid="input-outline-opacity"] (defaults to '100')
    const opacityInput = popupPage.locator('[data-testid="input-outline-opacity"]');
    await expect(opacityInput).toBeVisible();
    await expect(opacityInput).toHaveValue('100');

    // 5. Configure custom options:
    // - Change thickness to '6'
    await thicknessInput.fill('6');

    // - Change color using RGB input (or color picker) to 'rgb(0, 128, 255)' or '#0080ff'
    await colorInput.fill('rgb(0, 128, 255)');
    await colorPicker.fill('#0080ff').catch(() => {});

    // - Adjust opacity to '90'
    await opacityInput.fill('90');

    // - Set configuration name: 'Production Portal Guard'
    await popupPage.fill('[data-testid="input-config-name"]', 'Production Portal Guard');

    // - Set domain: 'app.labeler.test'
    await popupPage.fill('[data-testid="input-config-domain"]', 'app.labeler.test');

    // 6. Save configuration
    await popupPage.click('[data-testid="btn-save-config"]');

    // 7. Verify automatically redirected to Management Tab and configuration appears in the list
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="config-list"]')).toBeVisible();

    // Check that the configuration appears in the list (matching [data-testid^="config-card-"] or [data-testid^="config-item-"])
    const configCard = popupPage.locator('[data-testid^="config-card-"], [data-testid^="config-item-"]');
    await expect(configCard).toHaveCount(1);
    await expect(configCard.locator('[data-testid^="config-name-"]')).toHaveText('Production Portal Guard');
    await expect(
      configCard.locator('[data-testid^="config-pattern-"], [data-testid^="config-domain-"]')
    ).toHaveText('app.labeler.test');

    // 8. On matching target site (http://app.labeler.test:${BASE_PORT}/?env=production)
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=production`);
    await expect(page.locator('h1')).toHaveText('Acme Console (Vanilla MPA)');

    // Assert outline indicator [data-testid="indicator-border"] is visible
    const borderIndicator = page.locator('[data-testid="indicator-border"]');
    await expect(borderIndicator).toBeVisible();

    // Assert computed styles on the border indicator:
    // - Border color matches the configured RGB color (e.g. rgb(0, 128, 255))
    const borderColor = await borderIndicator.evaluate(
      (el) => window.getComputedStyle(el).borderColor || window.getComputedStyle(el).borderTopColor
    );
    expect(borderColor).toMatch(/rgb\(0,\s*128,\s*255\)/i);

    // - Border width / thickness matches the configured thickness (e.g. 6px)
    const borderWidth = await borderIndicator.evaluate(
      (el) => window.getComputedStyle(el).borderTopWidth || window.getComputedStyle(el).borderWidth
    );
    expect(borderWidth).toBe('6px');

    // - Opacity matches configured opacity (e.g. 0.9)
    const borderOpacity = await borderIndicator.evaluate(
      (el) => window.getComputedStyle(el).opacity
    );
    expect(Number.parseFloat(borderOpacity)).toBeCloseTo(0.9, 1);

    // 9. On non-matching domain: verify border does NOT render
    await page.goto(`http://other.domain.local:${BASE_PORT}/`);
    const nonMatchingBorder = page.locator('[data-testid="indicator-border"]');
    await expect(nonMatchingBorder).toHaveCount(0);

    // 10. Delete configuration:
    // Return to popup. ConfigurationCard has an ellipsis menu ([data-testid^="menu-trigger-"])
    // or direct delete button.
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

    // 11. Assert empty state
    await expect(
      popupPage.locator('[data-testid^="config-card-"], [data-testid^="config-item-"]')
    ).toHaveCount(0);
    await expect(popupPage.locator('[data-testid="empty-state"]')).toBeVisible();

    // 12. Refresh matching target site and verify border indicator is gone
    await page.bringToFront();
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=production`);
    await expect(page.locator('[data-testid="indicator-border"]')).toHaveCount(0);

    await popupPage.close();
  });
});
