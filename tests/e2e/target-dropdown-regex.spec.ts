import { test, expect, BASE_PORT } from './fixtures/extension';

test.describe('Stage 1 Target Configuration: Target Dropdown & Domain Regex', () => {
  test('allows selecting domain target type, exact vs regex match, validates regex, and triggers visual indicators', async ({
    page,
    context,
    extensionId,
  }) => {
    // 1. Open Extension Popup UI
    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId}/index.html`);
    // The side panel opens on the Current Tab View; this flow starts from Manage.
    await popupPage.click('[data-testid="btn-header-manage"]');

    // Initially, empty state is displayed
    await expect(popupPage.locator('[data-testid="empty-state"]')).toBeVisible();

    // 2. Click "+ Add" button
    await popupPage.click('[data-testid="btn-header-add"]');
    await expect(popupPage.locator('[data-testid="view-add-config"]')).toBeVisible();

    // 3. Verify Stage 1 Target Dropdowns
    const targetTypeSelect = popupPage.locator('[data-testid="select-target-type"]');
    await expect(targetTypeSelect).toBeVisible();
    await expect(targetTypeSelect).toHaveValue('domain');

    // Right now, 'domain' is the only option
    const targetOptions = await targetTypeSelect.locator('option').allInnerTexts();
    expect(targetOptions).toContain('Domain');

    // When domain is selected, match type dropdown is available
    const matchTypeSelect = popupPage.locator('[data-testid="select-match-type"]');
    await expect(matchTypeSelect).toBeVisible();
    await expect(matchTypeSelect).toHaveValue('exact');

    // Verify match type options: exact match and regular expression
    const matchOptions = await matchTypeSelect.locator('option').allInnerTexts();
    expect(matchOptions).toEqual(expect.arrayContaining(['Exact Match', 'Regular Expression']));

    // 4. Test Regex Validation Error
    await popupPage.fill('[data-testid="input-config-name"]', 'Regex Domain Test Rule');
    await matchTypeSelect.selectOption('regex');
    await popupPage.fill('[data-testid="input-config-domain"]', '[invalid(regex');
    await popupPage.click('[data-testid="btn-save-config"]');

    // Expect invalid regex error message
    const regexError = popupPage.locator('[data-testid="error-config-domain-regex"]');
    await expect(regexError).toBeVisible();
    await expect(regexError).toContainText(/Invalid regular expression/i);

    // 5. Provide valid domain regex pattern and save
    await popupPage.fill('[data-testid="input-config-domain"]', '.*\\.labeler\\.test');
    await popupPage.click('[data-testid="btn-save-config"]');

    // 6. Verify redirected to Management Tab and configuration appears in the list
    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();
    const configCard = popupPage.locator('[data-testid^="config-card-"], [data-testid^="config-item-"]');
    await expect(configCard).toHaveCount(1);
    await expect(configCard.locator('[data-testid^="config-name-"]')).toHaveText('Regex Domain Test Rule');
    await expect(
      configCard.locator('[data-testid^="config-pattern-"], [data-testid^="config-domain-"]')
    ).toHaveText('.*\\.labeler\\.test');

    // 7. Test on matching target site (http://app.labeler.test:${BASE_PORT}/)
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=production`);
    const borderIndicator = page.locator('[data-testid="indicator-border"]');
    await expect(borderIndicator).toBeVisible();

    // 8. Test edit mode restores Target dropdown and Regex Match Type
    await popupPage.bringToFront();
    const menuTrigger = popupPage.locator('[data-testid^="menu-trigger-"]').first();
    await menuTrigger.click();
    const editMenuItem = popupPage.locator('[data-testid="menu-item-edit"], button:has-text("Edit")').first();
    await editMenuItem.click();

    await expect(popupPage.locator('[data-testid="view-add-config"]')).toBeVisible();
    await expect(popupPage.locator('[data-testid="select-target-type"]')).toHaveValue('domain');
    await expect(popupPage.locator('[data-testid="select-match-type"]')).toHaveValue('regex');
    await expect(popupPage.locator('[data-testid="input-config-domain"]')).toHaveValue('.*\\.labeler\\.test');

    // 9. Switch back to Exact Match
    await popupPage.locator('[data-testid="select-match-type"]').selectOption('exact');
    await popupPage.fill('[data-testid="input-config-domain"]', 'app.labeler.test');
    await popupPage.click('[data-testid="btn-save-config"]');

    await expect(popupPage.locator('[data-testid="view-manage"]')).toBeVisible();
    await expect(
      configCard.locator('[data-testid^="config-pattern-"], [data-testid^="config-domain-"]')
    ).toHaveText('app.labeler.test');
  });
});
