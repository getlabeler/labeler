import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';

/**
 * Opening and saving a configuration must keep the stored fields of extractions that the
 * Stage 2 editor CAN edit (specs/06-user-interface/spec.md, Stage 2). Save starts from the
 * stored extraction and overwrites only the fields the form owns. Before this fix, Save
 * rebuilt each editable extraction from the form, so `id` and `capture` on a query
 * extraction were lost.
 */
const seeded = {
  id: 'keep-fields',
  name: 'Keep fields',
  triggers: [{ type: 'host', pattern: '127.0.0.1' }],
  extractions: [
    { id: 'ext-tld', type: 'domain', part: 'tld', targetVariable: 'SITE_TLD' },
    {
      id: 'ext-env',
      type: 'query',
      key: 'env',
      capture: { pattern: '^(\\w+)', group: 1 },
      targetVariable: 'ENV',
      defaultValue: 'none',
    },
    { id: 'ext-path', type: 'url', part: 'pathname', targetVariable: 'PATH_NAME' },
  ],
  actions: [{ type: 'banner', position: 'top', color: '#000', text: 'ENV {{$ENV}}' }],
};

async function openEditor(panel: import('@playwright/test').Page): Promise<void> {
  await panel.click('[data-testid="btn-header-manage"]');
  await panel.locator('[data-testid^="menu-trigger-"]').first().click();
  await panel.locator('[data-testid="menu-item-edit"], button:has-text("Edit")').first().click();
  await expect(panel.locator('[data-testid="view-add-config"]')).toBeVisible();
}

async function save(panel: import('@playwright/test').Page): Promise<unknown[]> {
  await panel.click('[data-testid="btn-save-config"]');
  await expect(panel.locator('[data-testid="view-add-config"]')).toHaveCount(0);
  const stored = await panel.evaluate(async (key) => {
    const res = await chrome.storage.local.get(key);
    return ((res[key] as { configurations?: Array<{ extractions: unknown[] }> } | undefined)?.configurations) ?? [];
  }, LIBRARY_KEY);
  return stored[0].extractions;
}

test.describe('Save keeps stored fields of editable extractions', () => {
  test('open and save without changes: every editable extraction is unchanged in storage', async ({
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([seeded]);
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await openEditor(panel);
    await expect(panel.locator('[data-testid="extraction-row-source-1"]')).toHaveValue('query');

    expect(await save(panel)).toEqual(seeded.extractions);
    await panel.close();
  });

  test(`edit the target and clear the fallback: other stored fields stay, and the page on 127.0.0.1:${BASE_PORT} still works`, async ({
    page,
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([seeded]);
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await openEditor(panel);
    await panel.fill('[data-testid="extraction-row-targetVariable-1"]', 'STAGE');
    await panel.fill('[data-testid="extraction-row-defaultValue-1"]', '');
    await panel.fill('[data-testid="input-banner-text"]', 'ENV {{$STAGE}}');

    const exts = await save(panel);
    // A cleared fallback is removed (missing), never stored as "".
    expect(exts[1]).toEqual({
      id: 'ext-env',
      type: 'query',
      key: 'env',
      capture: { pattern: '^(\\w+)', group: 1 },
      targetVariable: 'STAGE',
    });
    expect(exts[0]).toEqual(seeded.extractions[0]);
    expect(exts[2]).toEqual(seeded.extractions[2]);
    await panel.close();

    const banner = page.locator('[data-testid="indicator-banner-top"]');
    await page.goto(`http://127.0.0.1:${BASE_PORT}/?env=staging`);
    await expect(banner).toContainText('ENV staging');

    // No ?env and no fallback any more: the value is missing and shows as empty.
    await page.goto(`http://127.0.0.1:${BASE_PORT}/`);
    await expect(page.locator('h1')).toBeVisible();
    await expect(banner).toHaveText('ENV');
  });

  test('changing the source keeps only the id: fields of the old source are not carried over', async ({
    page,
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([seeded]);
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await openEditor(panel);
    await panel.locator('[data-testid="extraction-row-source-1"]').selectOption('path');

    const exts = await save(panel);
    expect(exts[1]).toEqual({ id: 'ext-env', type: 'url', part: 'pathname', targetVariable: 'ENV', defaultValue: 'none' });
    await panel.close();

    await page.goto(`http://127.0.0.1:${BASE_PORT}/`);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toHaveText('ENV /');
  });
});
