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
});
