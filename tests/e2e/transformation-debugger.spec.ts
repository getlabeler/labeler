import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';

const seeded = {
  id: 'debugger-config',
  name: 'Debugger config',
  triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
  extractions: [
    { type: 'cookie', key: 'session', targetVariable: 'SESSION' },
    { type: 'query', key: 'env', targetVariable: 'ENV' },
  ],
  transformations: [
    { id: 'first', operation: 'to-upper', sourceVariable: 'ENV', targetVariable: 'LABEL' },
    { id: 'second', operation: 'to-lower', sourceVariable: 'ENV', targetVariable: 'LABEL' },
  ],
  actions: [{ type: 'banner', position: 'top', color: '#000', text: '{{$LABEL}}' }],
};

test.describe('Live transformation debugger on the active tab', () => {
  test('previews the active mock site, marks cookie inputs, follows reorders and input changes', async ({
    seedConfigurations,
    currentTab,
  }) => {
    await seedConfigurations([seeded]);
    const site = `http://app.labeler.test:${BASE_PORT}/?env=Qa`;
    const { windowId } = await currentTab.openWindow(site);
    const panel = await currentTab.openSidePanel(windowId);

    await panel.click('[data-testid="btn-header-manage"]');
    await panel.locator('[data-testid^="menu-trigger-"]').first().click();
    await panel.locator('[data-testid="menu-item-edit"], button:has-text("Edit")').first().click();
    await expect(panel.locator('[data-testid="view-add-config"]')).toBeVisible();

    // Tab mode follows the active tab of the window: the mock site.
    await expect(panel.locator('[data-testid="preview-active-url"]')).toContainText('app.labeler.test');
    await expect(panel.locator('[data-testid="preview-input-ENV"]')).toContainText('"Qa"');
    await expect(panel.locator('[data-testid="preview-input-SESSION"]')).toContainText('Not available in preview (cookie)');
    await expect(panel.locator('[data-testid="transformation-preview-first"]')).toContainText('"QA"');
    await expect(panel.locator('[data-testid="transformation-preview-second"]')).toContainText('"qa"');

    // Reorder: move "second" up; the preview follows the new order (same values, new positions).
    await panel.locator('[data-testid="transformation-drag-handle-second"]').click();
    await panel.keyboard.press('ArrowUp');
    await panel.keyboard.press('Enter');
    const steps = panel.locator('[data-testid^="transformation-step-"]');
    await expect(steps.nth(0)).toHaveAttribute('data-testid', 'transformation-step-second');
    await expect(panel.locator('[data-testid="transformation-preview-second"]')).toContainText('"qa"');

    // Change a step: the preview updates at once.
    await panel.locator('[data-testid="select-transformation-operation-first"]').selectOption('capitalize');
    await expect(panel.locator('[data-testid="transformation-preview-first"]')).toContainText('"Qa"');

    // Switch to a sample URL, then back to the tab.
    await panel.locator('[data-testid="select-preview-source"]').selectOption('sample');
    await panel.fill('[data-testid="input-preview-sample-url"]', 'http://10.0.0.5:3000/');
    await expect(panel.locator('[data-testid="transformation-preview-first"]')).toHaveAttribute('data-state', 'cleared');
    await panel.locator('[data-testid="select-preview-source"]').selectOption('tab');
    await expect(panel.locator('[data-testid="transformation-preview-first"]')).toContainText('"Qa"');
  });
});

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
    const stored = await panel.evaluate(async (key) => {
      const res = await chrome.storage.local.get(key);
      return ((res[key] as { configurations?: unknown[] } | undefined)?.configurations) ?? [];
    }, LIBRARY_KEY);
    expect(stored).toEqual([]);
    await panel.close();
  });
});
