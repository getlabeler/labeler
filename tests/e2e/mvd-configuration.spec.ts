import { test, expect, BASE_PORT } from './fixtures/extension';

test.describe('Minimum Viable Delivery: Configuration Management & Red Page Outline', () => {
  test('adds an exact domain configuration in popup UI, verifies management list, and asserts red page outline on target site', async ({
    page,
    context,
    extensionId,
  }) => {
    // 1. Open Extension Popup UI
    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId}/index.html`);

    // Initially, empty state should be displayed (no mocks)
    await expect(popupPage.locator('[data-testid="empty-state"]')).toBeVisible();

    // 2. Click "+ Add" button in header
    await popupPage.click('[data-testid="btn-header-add"]');
    await expect(popupPage.locator('[data-testid="view-add-config"]')).toBeVisible();

    // 3. Verify Stage summaries: 0 Extractions, 0 Transformations, Action: Red Outline
    await expect(popupPage.locator('[data-testid="section-extractions-summary"]')).toContainText('0 Configured');
    await expect(popupPage.locator('[data-testid="section-transformations-summary"]')).toContainText('0 Configured');
    await expect(popupPage.locator('[data-testid="section-action-summary"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="preview-border"]')).toContainText('Red Page Outline');

    // 4. Fill in Configuration Name and Exact Domain
    await popupPage.fill('[data-testid="input-config-name"]', 'Production Portal Guard');
    await popupPage.fill('[data-testid="input-config-domain"]', 'app.labeler.test');

    // 5. Save the configuration
    await popupPage.click('[data-testid="btn-save-config"]');

    // 6. Verify automatically redirected to Management Tab and configuration appears in the list
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="config-list"]')).toBeVisible();

    // Verify configuration item details
    const configCard = popupPage.locator('[data-testid^="config-item-"]');
    await expect(configCard).toHaveCount(1);
    await expect(configCard.locator('[data-testid^="config-name-"]')).toHaveText('Production Portal Guard');
    await expect(configCard.locator('[data-testid^="config-domain-"]')).toHaveText('app.labeler.test');
    await expect(configCard.locator('[data-testid^="config-action-"]')).toHaveText('Red Outline');
    await expect(configCard.locator('[data-testid^="config-extractions-"]')).toHaveText('0 Extractions');
    await expect(configCard.locator('[data-testid^="config-transformations-"]')).toHaveText('0 Transformations');

    // 7. Navigate to the matching domain on mock server
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=production`);
    await expect(page.locator('h1')).toHaveText('Acme Console (Vanilla MPA)');

    // 8. Assert that the red perimeter border is injected inside the Shadow DOM
    const borderIndicator = page.locator('[data-testid="indicator-border"]');
    await expect(borderIndicator).toBeVisible();

    // Verify border styling (red color)
    const borderColor = await borderIndicator.evaluate((el) => window.getComputedStyle(el).borderColor);
    expect(borderColor).toMatch(/rgb\(255, 0, 0\)|red/i);

    // 9. Navigate to a non-matching domain and verify border does NOT render
    await page.goto(`http://other.domain.local:${BASE_PORT}/`);
    const nonMatchingBorder = page.locator('[data-testid="indicator-border"]');
    await expect(nonMatchingBorder).toHaveCount(0);

    // 10. Return to popup management tab and delete the configuration
    await popupPage.bringToFront();
    const deleteBtn = popupPage.locator('[data-testid^="btn-delete-"]');
    await deleteBtn.click();

    // 11. Verify configuration is deleted and list returns to empty state
    await expect(popupPage.locator('[data-testid^="config-item-"]')).toHaveCount(0);
    await expect(popupPage.locator('[data-testid="empty-state"]')).toBeVisible();

    // 12. Refresh matching site and verify red border disappears
    await page.bringToFront();
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=production`);
    await expect(page.locator('[data-testid="indicator-border"]')).toHaveCount(0);

    await popupPage.close();
  });
});
