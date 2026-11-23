import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Stage 3 transformations editor (specs/06-user-interface/spec.md "Stage 3: Transformations"):
 * a user builds a step in the Add Configuration View, an invalid target blocks saving,
 * the saved step changes the banner text on the page, and editing keeps the step.
 */
test.describe('Transformations editor (Stage 3)', () => {
  test('create a to-upper step in the editor and see it applied on the page', async ({ page, context, extensionId }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click('[data-testid="btn-header-add"]');
    await expect(panel.locator('[data-testid="view-add-config"]')).toBeVisible();

    await panel.fill('[data-testid="input-config-name"]', 'Env banner');
    await panel.fill('[data-testid="input-config-domain"]', 'app.labeler.test');

    // Stage 2: extract ?env= into ENV.
    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('query');
    await panel.fill('[data-testid="extraction-row-queryKey-0"]', 'env');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'ENV');

    // Stage 3: one to-upper step from $ENV into ENV_UP.
    const badge = panel.locator('[data-testid="badge-transformations-count"]');
    await expect(badge).toHaveText('0 Configured');
    await panel.click('[data-testid="btn-add-transformation"]');
    await expect(badge).toHaveText('1 Configured');
    const stepRow = panel.locator('[data-testid^="transformation-step-"]');
    await expect(stepRow).toHaveCount(1);
    await expect(stepRow.locator('[data-testid^="select-transformation-operation-"]')).toHaveValue('to-upper');
    await expect(stepRow.locator('[data-testid^="select-transformation-source-"]')).toHaveValue('ENV');

    // An invalid target name shows an error and blocks saving.
    const target = stepRow.locator('[data-testid^="input-transformation-target-"]');
    await target.fill('1BAD');
    await expect(stepRow.locator('[data-testid^="error-transformation-"]')).toBeVisible();
    await target.fill('ENV_UP');
    await expect(stepRow.locator('[data-testid^="error-transformation-"]')).toHaveCount(0);

    // Stage 4: a banner that shows the transformed value.
    await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
    await panel.fill('[data-testid="input-banner-text"]', '{{$ENV_UP}} ZONE');
    await panel.click('[data-testid="btn-save-config"]');
    // The form returns to the view that opened it (here the Current Tab View).
    await expect(panel.locator('[data-testid="view-add-config"]')).toHaveCount(0);

    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=staging`);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toContainText('STAGING ZONE');

    // Editing keeps the stored step.
    await panel.click('[data-testid="btn-header-manage"]');
    await panel.locator('[data-testid^="menu-trigger-"]').first().click();
    await panel.locator('[data-testid="menu-item-edit"], button:has-text("Edit")').first().click();
    await expect(panel.locator('[data-testid="view-add-config"]')).toBeVisible();
    await expect(panel.locator('[data-testid="badge-transformations-count"]')).toHaveText('1 Configured');
    await expect(panel.locator('[data-testid^="input-transformation-target-"]')).toHaveValue('ENV_UP');
    await panel.close();
  });

  test('a step whose source does not exist blocks saving', async ({ context, extensionId }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-name"]', 'No source');
    await panel.fill('[data-testid="input-config-domain"]', 'app.labeler.test');

    // No extraction, so the new step has no source variable.
    await panel.click('[data-testid="btn-add-transformation"]');
    await expect(panel.locator('[data-testid^="error-transformation-"]')).toContainText('Select a source variable.');
    await panel.click('[data-testid="btn-save-config"]');
    await expect(panel.locator('[data-testid="view-add-config"]')).toBeVisible();
    await expect(panel.locator('[data-testid="view-manage"]')).toHaveCount(0);
    await panel.close();
  });
});
