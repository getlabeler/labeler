import { test, expect } from './fixtures/extension';

/**
 * Live transformation debugger (specs/03-transform/spec.md §1.7, fallbacks/spec.md §1.4):
 * each step shows Defined, Empty String or Cleared with a reason, for a sample URL.
 */
test.describe('Live transformation debugger', () => {
  test('shows the three states for a sample URL and updates when the input changes', async ({ context, extensionId }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await panel.click('[data-testid="btn-header-add"]');
    await panel.fill('[data-testid="input-config-domain"]', 'app.labeler.test');

    await panel.click('[data-testid="btn-add-extraction"]');
    await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('query');
    await panel.fill('[data-testid="extraction-row-queryKey-0"]', 'env');
    await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'ENV');

    const steps = panel.locator('[data-testid^="transformation-step-"]');
    const idOf = async (i: number) => ((await steps.nth(i).getAttribute('data-testid')) ?? '').replace('transformation-step-', '');

    // Step 1: to-upper ENV -> UP.
    await panel.click('[data-testid="btn-add-transformation"]');
    const up = await idOf(0);
    await panel.fill(`[data-testid="input-transformation-target-${up}"]`, 'UP');
    // Step 2: replace-all "QA" in UP -> BLANK (an empty string).
    await panel.click('[data-testid="btn-add-transformation"]');
    const blank = await idOf(1);
    await panel.locator(`[data-testid="select-transformation-operation-${blank}"]`).selectOption('replace-all');
    await panel.locator(`[data-testid="select-transformation-source-${blank}"]`).selectOption('UP');
    await panel.fill(`[data-testid="input-transformation-search-${blank}"]`, 'QA');
    await panel.fill(`[data-testid="input-transformation-target-${blank}"]`, 'BLANK');
    // Step 3: base64-decode ENV -> DECODED ("qa" is not UTF-8 after decoding).
    await panel.click('[data-testid="btn-add-transformation"]');
    const dec = await idOf(2);
    await panel.locator(`[data-testid="select-transformation-operation-${dec}"]`).selectOption('base64-decode');
    await panel.locator(`[data-testid="select-transformation-source-${dec}"]`).selectOption('ENV');
    await panel.fill(`[data-testid="input-transformation-target-${dec}"]`, 'DECODED');

    // The side panel's own tab is not a web page, so tab mode explains that.
    await expect(panel.locator('[data-testid="preview-error"]')).toContainText('http or https');

    await panel.locator('[data-testid="select-preview-source"]').selectOption('sample');
    await panel.fill('[data-testid="input-preview-sample-url"]', 'http://app.labeler.test:4100/?env=qa');
    await expect(panel.locator('[data-testid="preview-input-ENV"]')).toContainText('"qa"');

    const upPreview = panel.locator(`[data-testid="transformation-preview-${up}"]`);
    await expect(upPreview).toHaveAttribute('data-state', 'defined');
    await expect(upPreview).toContainText('"QA"');
    const blankPreview = panel.locator(`[data-testid="transformation-preview-${blank}"]`);
    await expect(blankPreview).toHaveAttribute('data-state', 'empty');
    await expect(panel.locator(`[data-testid="pill-empty-string-${blank}"]`)).toHaveText('[Empty String]');
    const decPreview = panel.locator(`[data-testid="transformation-preview-${dec}"]`);
    await expect(decPreview).toHaveAttribute('data-state', 'cleared');
    await expect(panel.locator(`[data-testid="preview-reason-${dec}"]`)).toContainText('Invalid Base64');

    // A URL without ?env: ENV is missing, so step 1 is cleared with that reason.
    await panel.fill('[data-testid="input-preview-sample-url"]', 'http://10.0.0.5:3000/');
    await expect(upPreview).toHaveAttribute('data-state', 'cleared');
    await expect(panel.locator(`[data-testid="preview-reason-${up}"]`)).toHaveText('Input variable undefined');

    // The preview changes nothing: the steps are unchanged and nothing was saved.
    await expect(steps).toHaveCount(3);
    const stored = await panel.evaluate(async () => (await chrome.storage.local.get('configurations')).configurations ?? []);
    expect(stored).toEqual([]);
    await panel.close();
  });
});
