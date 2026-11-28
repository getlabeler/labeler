import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Predicate field in the action editor (specs/04-action/predicates/spec.md rule 7):
 * a typo is reported as an undeclared variable and blocks saving; after the fix,
 * the action is gated on the page.
 */
test.describe('Predicate field in the action editor', () => {
  test('a typo is reported, the fix saves, and the action is gated on the page', async ({ page, context, extensionId }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-name"]', 'Admin banner');
    await panel.fill('[data-testid="input-config-domain"]', 'app.labeler.test');

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('query');
    await panel.fill('[data-testid="extraction-row-queryKey-0"]', 'role');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'ROLE');

    await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
    await panel.fill('[data-testid="input-banner-text"]', 'ADMIN SESSION');

    // A typo: $RLOE is not declared.
    await panel.locator('[data-testid="btn-condition-only-when"]').click();
    await panel.locator('[data-testid="tab-condition-formula"]').click();
    const predicate = panel.locator('[data-testid="input-action-predicate"]');
    await predicate.fill("$RLOE == 'admin'");
    const error = panel.locator('[data-testid="error-action-predicate"]');
    await expect(error).toContainText('$RLOE');
    await panel.click('[data-testid="btn-save-config"]');
    await expect(panel.locator('[data-testid="view-add-config"]')).toBeVisible();

    // A syntax error shows plain message without character number.
    await predicate.fill("$ROLE = 'admin'");
    await expect(error).toContainText('Use == to compare');
    await expect(error).not.toContainText('character');

    // The fix saves.
    await predicate.fill("$ROLE == 'admin'");
    await expect(error).toHaveCount(0);
    await panel.click('[data-testid="btn-save-config"]');
    await expect(panel.locator('[data-testid="view-add-config"]')).toHaveCount(0);

    await page.goto(`http://app.labeler.test:${BASE_PORT}/?role=admin`);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toContainText('ADMIN SESSION');
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?role=viewer`);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toHaveCount(0);
    // No ?role at all: $ROLE is missing, so == 'admin' is false.
    await page.goto(`http://app.labeler.test:${BASE_PORT}/`);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toHaveCount(0);

    // The action list marks the action as conditional, and editing keeps the predicate.
    await panel.click('[data-testid="btn-header-manage"]');
    await panel.locator('[data-testid^="menu-trigger-"]').first().click();
    await panel.locator('[data-testid="menu-item-edit"], button:has-text("Edit")').first().click();
    await panel.locator('[data-testid="tab-condition-formula"]').click();
    await expect(panel.locator('[data-testid="input-action-predicate"]')).toHaveValue("$ROLE == 'admin'");
    await panel.close();
  });

  test('a closed action whose predicate becomes invalid blocks saving with a visible message', async ({ context, extensionId }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-name"]', 'Gated');
    await panel.fill('[data-testid="input-config-domain"]', 'app.labeler.test');
    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('query');
    await panel.fill('[data-testid="extraction-row-queryKey-0"]', 'role');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'ROLE');

    await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
    await panel.fill('[data-testid="input-banner-text"]', 'ADMIN');
    await panel.locator('[data-testid="btn-condition-only-when"]').click();
    await panel.locator('[data-testid="tab-condition-formula"]').click();
    await panel.fill('[data-testid="input-action-predicate"]', "$ROLE == 'admin'");
    await panel.click('[data-testid="btn-save-action"]');
    await expect(panel.locator('[data-testid="action-conditional-0"]')).toBeVisible();
    await expect(panel.locator('[data-testid="action-conditional-0"]')).toContainText('Only when');
    await expect(panel.locator('[data-testid="action-conditional-0"]')).toContainText('ROLE is "admin"');

    // Remove the extraction: $ROLE is now undeclared in a closed action.
    await panel.click('[data-testid="extraction-row-remove-0"]');
    await panel.click('[data-testid="btn-save-config"]');
    const general = panel.locator('[data-testid="error-config-general"]');
    await expect(general).toBeVisible();
    await expect(general).toContainText('Action #1 predicate');
    await expect(general).toContainText('$ROLE');
    await expect(panel.locator('[data-testid="view-add-config"]')).toBeVisible();
    await panel.close();
  });
});
