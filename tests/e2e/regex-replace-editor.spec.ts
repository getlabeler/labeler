import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Regex replace step (specs/03-transform/find-replace/spec.md, specs/spec.md requirement 6):
 * an unsupported pattern is reported and blocks saving; a valid pattern with a capture
 * group changes the banner on the page.
 */
test.describe('Regex replace step in the editor', () => {
  test('a lookahead is rejected, then a capture-group pattern formats the banner', async ({ page, context, extensionId }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-name"]', 'Branch banner');
    await panel.fill('[data-testid="input-config-domain"]', 'app.labeler.test');

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('query');
    await panel.fill('[data-testid="extraction-row-queryKey-0"]', 'branch');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'BRANCH');

    await panel.click('[data-testid="btn-add-transformation"]');
    const step = panel.locator('[data-testid^="transformation-step-"]').first();
    const id = ((await step.getAttribute('data-testid')) ?? '').replace('transformation-step-', '');
    await step.locator('[data-testid^="select-transformation-operation-"]').selectOption('regex-replace');

    await panel.fill(`[data-testid="input-transformation-pattern-${id}"]`, 'feature(?=/)');
    await expect(panel.locator(`[data-testid="error-transformation-${id}"]`)).toContainText('Lookahead');
    // The invalid pattern blocks saving.
    await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
    await panel.fill('[data-testid="input-banner-text"]', 'Ticket {{$BRANCH}}');
    await panel.click('[data-testid="btn-save-config"]');
    await expect(panel.locator('[data-testid="view-add-config"]')).toBeVisible();

    await panel.fill(`[data-testid="input-transformation-pattern-${id}"]`, '^feature/([A-Z]+-\\d+).*');
    await panel.fill(`[data-testid="input-transformation-replacement-${id}"]`, '[$1]');
    await panel.fill(`[data-testid="input-transformation-flags-${id}"]`, 'i');
    await expect(panel.locator(`[data-testid="error-transformation-${id}"]`)).toHaveCount(0);

    await panel.click('[data-testid="btn-save-config"]');
    await expect(panel.locator('[data-testid="view-add-config"]')).toHaveCount(0);

    await page.goto(`http://app.labeler.test:${BASE_PORT}/?branch=feature/ISSUE-104-login-fix`);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toContainText('Ticket [ISSUE-104]');
    await panel.close();
  });
});
