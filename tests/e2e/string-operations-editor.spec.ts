import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Split, substring, literal replace and lookup steps (specs/03-transform/split-substring,
 * find-replace, lookup-table): a split + lookup chain built in the editor changes the banner.
 */
test.describe('String operation steps in the editor', () => {
  test('a split + lookup chain built in the editor maps the query value on the page', async ({ page, context, extensionId }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-name"]', 'Region banner');
    await panel.fill('[data-testid="input-config-domain"]', 'app.labeler.test');

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('query');
    await panel.fill('[data-testid="extraction-row-queryKey-0"]', 'cluster');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'CLUSTER');

    const steps = panel.locator('[data-testid^="transformation-step-"]');

    // Step 1: split-take "-" left 1 into CODE.
    await panel.click('[data-testid="btn-add-transformation"]');
    const first = steps.nth(0);
    const firstId = ((await first.getAttribute('data-testid')) ?? '').replace('transformation-step-', '');
    await first.locator('[data-testid^="select-transformation-operation-"]').selectOption('split-take');
    await panel.fill(`[data-testid="input-transformation-delimiter-${firstId}"]`, '-');
    await panel.fill(`[data-testid="input-transformation-target-${firstId}"]`, 'CODE');

    // Step 2: lookup CODE -> ENV with qa -> QA environment, default PROD.
    await panel.click('[data-testid="btn-add-transformation"]');
    const second = steps.nth(1);
    const secondId = ((await second.getAttribute('data-testid')) ?? '').replace('transformation-step-', '');
    await second.locator('[data-testid^="select-transformation-operation-"]').selectOption('lookup');
    await expect(second.locator('[data-testid^="select-transformation-source-"]')).toHaveValue('CODE');
    await panel.click(`[data-testid="btn-add-lookup-row-${secondId}"]`);
    await panel.fill(`[data-testid="input-lookup-key-${secondId}-0"]`, 'qa');
    await panel.fill(`[data-testid="input-lookup-value-${secondId}-0"]`, 'QA environment');
    await panel.fill(`[data-testid="input-lookup-default-${secondId}"]`, 'PROD');
    await panel.fill(`[data-testid="input-transformation-target-${secondId}"]`, 'ENV');
    await expect(panel.locator('[data-testid^="error-transformation-"]')).toHaveCount(0);

    await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
    await panel.fill('[data-testid="input-banner-text"]', 'Env: {{$ENV}}');
    await panel.click('[data-testid="btn-save-config"]');
    await expect(panel.locator('[data-testid="view-add-config"]')).toHaveCount(0);

    const banner = page.locator('[data-testid="indicator-banner-top"]');
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?cluster=QA-west-01`);
    await expect(banner).toContainText('Env: QA environment');
    // A missing query value: the lookup default applies.
    await page.goto(`http://app.labeler.test:${BASE_PORT}/`);
    await expect(banner).toContainText('Env: PROD');

    // Editing keeps the parameters.
    await panel.click('[data-testid="btn-header-manage"]');
    await panel.locator('[data-testid^="menu-trigger-"]').first().click();
    await panel.locator('[data-testid="menu-item-edit"], button:has-text("Edit")').first().click();
    await expect(panel.locator(`[data-testid="input-transformation-delimiter-${firstId}"]`)).toHaveValue('-');
    await expect(panel.locator(`[data-testid="input-lookup-key-${secondId}-0"]`)).toHaveValue('qa');
    await expect(panel.locator(`[data-testid="input-lookup-default-${secondId}"]`)).toHaveValue('PROD');
    await panel.close();
  });

  test('removing a lookup row keeps the DOM nodes of the rows after it', async ({ context, extensionId }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click('[data-testid="btn-header-add"]');
    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'ENV');
    await panel.click('[data-testid="btn-add-transformation"]');
    const step = panel.locator('[data-testid^="transformation-step-"]').first();
    const id = ((await step.getAttribute('data-testid')) ?? '').replace('transformation-step-', '');
    await step.locator('[data-testid^="select-transformation-operation-"]').selectOption('lookup');

    for (const [i, key] of ['a', 'b', 'c'].entries()) {
      await panel.click(`[data-testid="btn-add-lookup-row-${id}"]`);
      await panel.fill(`[data-testid="input-lookup-key-${id}-${i}"]`, key);
    }
    // Mark the input of row "c". With index keys, React would reuse the "a" node for "b",
    // and the "c" node would be removed.
    await panel.locator(`[data-testid="input-lookup-key-${id}-2"]`).evaluate((el) => el.setAttribute('data-mark', 'c'));
    await panel.click(`[data-testid="btn-delete-lookup-row-${id}-0"]`);

    await expect(panel.locator(`[data-testid="input-lookup-key-${id}-0"]`)).toHaveValue('b');
    const marked = panel.locator('[data-mark="c"]');
    await expect(marked).toHaveCount(1);
    await expect(marked).toHaveValue('c');
    await expect(marked).toHaveAttribute('data-testid', `input-lookup-key-${id}-1`);
    await panel.close();
  });
});
