import { test, expect, BASE_PORT, LIBRARY_KEY } from './fixtures/extension';

/**
 * Invalid stored configurations are excluded from evaluation and from the side panel
 * (specs/05-configuration/spec.md "Schema Enforcement"), but they stay untouched in storage.
 * An invalid configuration placed first must not win First-Match-Wins over a valid one.
 */

const SITE_URL = `http://app.labeler.test:${BASE_PORT}/?env=production`;

const invalidFirst = {
  id: 'invalid-first',
  name: 'Invalid first',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
  actions: [{ type: 'explode', text: 'BROKEN' }],
};

const validSecond = {
  id: 'valid-second',
  name: 'Valid second',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
  actions: [{ type: 'banner', position: 'top', text: 'VALID SECOND', color: '#10b981' }],
};

test.describe('Storage validation: invalid configurations are skipped', () => {
  test('an invalid configuration is skipped on the page and in the side panel, and stays in storage', async ({
    page,
    context,
    extensionId,
    seedConfigurations,
  }) => {
    await seedConfigurations([invalidFirst, validSecond], { allowInvalid: true });

    await page.goto(SITE_URL);
    await expect(page.locator('h1')).toHaveText('Acme Console (Vanilla MPA)');

    const banner = page.locator('[data-testid="indicator-banner-top"]');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('VALID SECOND');

    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/index.html`);
    // The side panel opens on the Current Tab View; cards live in the Management View.
    await panel.getByTestId('btn-header-manage').click();
    await expect(panel.getByTestId('config-card-valid-second')).toBeVisible();
    await expect(panel.getByTestId('config-card-invalid-first')).toHaveCount(0);

    const storedIds = await panel.evaluate(async (key) => {
      const data = await chrome.storage.local.get(key);
      const lib = data[key] as { configurations?: Array<{ id: string }> } | undefined;
      return (lib?.configurations ?? []).map((c) => c.id);
    }, LIBRARY_KEY);
    expect(storedIds).toEqual(['invalid-first', 'valid-second']);
    await panel.close();
  });

  test('a newer schemaVersion library shows a storage error banner and reports an error on Save without erasing storage', async ({
    context,
    extensionId,
  }) => {
    const panel = await context.newPage();
    const pageErrors: string[] = [];
    panel.on('pageerror', (err) => pageErrors.push(err.message));

    await panel.goto(`chrome-extension://${extensionId}/index.html`);

    // Seed a newer-version library (e.g. left behind by a downgrade) directly in storage.
    await panel.evaluate(
      async ({ key, config }) => {
        await chrome.storage.local.set({ [key]: { schemaVersion: 2, configurations: [config] } });
      },
      { key: LIBRARY_KEY, config: validSecond },
    );

    await panel.reload();

    // The side panel must immediately surface the incompatible library error.
    const storageBanner = panel.getByTestId('banner-storage-error');
    await expect(storageBanner).toBeVisible();
    await expect(storageBanner).toContainText(/newer Labeler/i);

    // Attempting to add and save a configuration must show an inline error and keep storage intact.
    await panel.getByTestId('btn-header-add').click();
    await expect(panel.getByTestId('view-add-config')).toBeVisible();
    await panel.getByTestId('input-config-name').fill('Blocked Rule');
    await panel.getByTestId('input-config-domain').fill('example.com');
    await panel.getByTestId('btn-save-config').click();

    await expect(panel.getByTestId('view-add-config')).toBeVisible();
    const formError = panel.getByTestId('error-config-general');
    await expect(formError).toBeVisible();
    await expect(formError).toContainText(/newer Labeler/i);
    expect(pageErrors).toEqual([]);

    // Confirm the v2 library in storage was not erased.
    const stored = await panel.evaluate(async (key) => {
      const data = await chrome.storage.local.get(key);
      return data[key] as { schemaVersion?: number; configurations?: Array<{ id: string }> } | undefined;
    }, LIBRARY_KEY);
    expect(stored?.schemaVersion).toBe(2);
    expect(stored?.configurations?.map((c) => c.id)).toEqual(['valid-second']);

    await panel.close();
  });
});
