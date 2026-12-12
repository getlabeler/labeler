import { test, expect, LIBRARY_KEY } from './fixtures/extension';

/**
 * Editing a configuration must not change extractions that the editor cannot edit
 * (URL regex capture). Before this fix, opening and saving the configuration replaced them
 * with a domain HOSTNAME extraction. A cookie extraction is an editable Cookie row and is
 * also saved unchanged.
 */
const seeded = {
  id: 'preserve-me',
  name: 'Preserve me',
  triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
  extractions: [
    { id: 'ext-session', type: 'cookie', key: 'session', targetVariable: 'SESSION' },
    { id: 'ext-env', type: 'query', key: 'env', targetVariable: 'ENV' },
    { type: 'url', part: 'href', capture: { pattern: '^https?://([a-z]+)\\.' }, targetVariable: 'SUB' },
  ],
  actions: [{ type: 'banner', position: 'top', color: '#000', text: '{{$ENV}}' }],
};

test('opening and saving a configuration keeps cookie and URL-regex extractions unchanged', async ({
  context,
  extensionId,
  seedConfigurations,
}) => {
  await seedConfigurations([seeded]);
  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/index.html`);
  await panel.click('[data-testid="btn-header-manage"]');
  await panel.locator('[data-testid^="menu-trigger-"]').first().click();
  await panel.locator('[data-testid="menu-item-edit"], button:has-text("Edit")').first().click();

  await expect(panel.locator('[data-testid="extraction-row-readonly-0"]')).toHaveCount(0);
  await expect(panel.locator('[data-testid="extraction-row-source-0"]')).toHaveValue('cookie');
  await expect(panel.locator('[data-testid="extraction-row-source-1"]')).toHaveValue('query');
  await expect(panel.locator('[data-testid="extraction-row-readonly-2"]')).toContainText('url');

  await panel.click('[data-testid="btn-save-config"]');
  await expect(panel.locator('[data-testid="view-add-config"]')).toHaveCount(0);

  const stored = await panel.evaluate(async (key) => {
    const res = await chrome.storage.local.get(key);
    return ((res[key] as { configurations?: Array<{ extractions: unknown[] }> } | undefined)?.configurations) ?? [];
  }, LIBRARY_KEY);
  const exts = stored[0].extractions;
  expect(exts[0]).toEqual(seeded.extractions[0]);
  expect(exts[1]).toMatchObject({ type: 'query', key: 'env', targetVariable: 'ENV' });
  expect(exts[2]).toEqual(seeded.extractions[2]);
  await panel.close();
});
