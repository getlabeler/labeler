import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';

/**
 * A Hash extraction built in the Stage 2 editor must work on the page.
 * specs/02-extract/url/spec.md defines the hash as `source: "url", key: "hash"`
 * (the fragment including `#`, URL-decoded). Before this fix the editor saved
 * `type: "hash"`, which the engine does not know, so the value was always undefined.
 */
async function addHashConfiguration(
  panel: import('@playwright/test').Page,
  domain: string,
  fallback?: string,
): Promise<void> {
  await panel.click('[data-testid="btn-header-add"]');
  await expect(panel.locator('[data-testid="view-add-config"]')).toBeVisible();
  await panel.fill('[data-testid="input-config-name"]', 'Section banner');
  await panel.fill('[data-testid="input-config-domain"]', domain);

  await panel.click('[data-testid="btn-add-extraction"]');
  await panel.locator('[data-testid="extraction-row-source-0"]').selectOption('hash');
  await panel.fill('[data-testid="extraction-row-targetVariable-0"]', 'SECTION');
  if (fallback !== undefined) await panel.fill('[data-testid="extraction-row-defaultValue-0"]', fallback);

  await panel.locator('[data-testid="select-action-type"]').selectOption('banner');
  await panel.fill('[data-testid="input-banner-text"]', 'AT {{$SECTION}}');
  await panel.click('[data-testid="btn-save-config"]');
  await expect(panel.locator('[data-testid="view-add-config"]')).toHaveCount(0);
}

async function storedExtractions(panel: import('@playwright/test').Page): Promise<unknown[]> {
  const stored = await panel.evaluate(async (key) => {
    const res = await chrome.storage.local.get(key);
    return ((res[key] as { configurations?: Array<{ extractions: unknown[] }> } | undefined)?.configurations) ?? [];
  }, LIBRARY_KEY);
  return stored[0].extractions;
}

test.describe('Hash extraction built in the editor', () => {
  test(`saves source url / key hash and shows the fragment on app.labeler.test:${BASE_PORT}`, async ({
    page,
    context,
    extensionId,
  }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    await addHashConfiguration(panel, 'app.labeler.test', 'no-section');

    const [ext] = await storedExtractions(panel);
    expect(ext).toMatchObject({ type: 'url', part: 'hash', targetVariable: 'SECTION', defaultValue: 'no-section' });
    expect(ext).not.toHaveProperty('capture');

    await page.goto(`http://app.labeler.test:${BASE_PORT}/#security`);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toContainText('AT #security');

    // No fragment: the value is missing, so the fallback applies.
    await page.goto(`http://app.labeler.test:${BASE_PORT}/`);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toContainText('AT no-section');

    // Opening and saving again keeps the row as Hash.
    await panel.click('[data-testid="btn-header-manage"]');
    await panel.locator('[data-testid^="menu-trigger-"]').first().click();
    await panel.locator('[data-testid="menu-item-edit"], button:has-text("Edit")').first().click();
    await expect(panel.locator('[data-testid="extraction-row-source-0"]')).toHaveValue('hash');
    await panel.click('[data-testid="btn-save-config"]');
    await expect(panel.locator('[data-testid="view-add-config"]')).toHaveCount(0);
    expect((await storedExtractions(panel))[0]).toEqual(ext);
    await panel.close();
  });

  test(`decodes the fragment on an IP-only host with a port (127.0.0.1:${BASE_PORT}), no fallback`, async ({
    page,
    context,
    extensionId,
  }) => {
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    // The domain input strips the port, so the trigger is the bare IP.
    await addHashConfiguration(panel, `127.0.0.1:${BASE_PORT}`);
    const [ext] = await storedExtractions(panel);
    expect(ext).toMatchObject({ type: 'url', part: 'hash', targetVariable: 'SECTION' });
    expect(ext).not.toHaveProperty('defaultValue');
    await panel.close();

    const banner = page.locator('[data-testid="indicator-banner-top"]');
    await page.goto(`http://127.0.0.1:${BASE_PORT}/#team%20a`);
    await expect(banner).toContainText('AT #team a');

    // No fragment, then an empty one: the value is missing and the banner shows it as empty.
    for (const path of ['/', '/#']) {
      await page.goto(`http://127.0.0.1:${BASE_PORT}${path}`);
      await expect(page.locator('h1')).toBeVisible();
      await expect(banner).toHaveText('AT');
      await expect(banner).not.toContainText('undefined');
    }
  });
});
