import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Transform stage end to end (specs/03-transform/spec.md, string-transforms/spec.md):
 * an imported configuration with transformation steps shows the transformed values
 * in a banner and in the tab title.
 */

const config = {
  id: 'transform-casing',
  name: 'Transform casing',
  triggers: [{ type: 'domain', pattern: 'app.labeler.test' }],
  extractions: [{ type: 'query', targetVariable: 'ENV', paramKey: 'env' }],
  transformations: [
    { id: 't1', operation: 'trim', sourceVariable: 'ENV' },
    { id: 't2', operation: 'capitalize', sourceVariable: 'ENV', targetVariable: 'ENV_TITLE' },
    { id: 't3', operation: 'to-upper', sourceVariable: 'ENV' },
  ],
  actions: [
    { type: 'banner', position: 'top', color: '#b91c1c', content: '{{$ENV}} environment ({{$ENV_TITLE}})' },
    { type: 'tab_title', mode: 'prefix', text: '[{{$ENV}}] ' },
  ],
};

test.describe('Transformations: casing and trim steps', () => {
  test('the banner and the tab title show transformed values', async ({ page, seedConfigurations }) => {
    await seedConfigurations([config]);

    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=%20%20production%20`);

    const banner = page.locator('[data-testid="indicator-banner-top"]');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('PRODUCTION environment (Production)');
    await expect(page).toHaveTitle(/^\[PRODUCTION\] /);
  });

  test('a missing input stays empty and never renders "undefined"', async ({ page, seedConfigurations }) => {
    await seedConfigurations([config]);

    await page.goto(`http://app.labeler.test:${BASE_PORT}/`);

    const banner = page.locator('[data-testid="indicator-banner-top"]');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('environment ()');
    await expect(banner).not.toContainText('undefined');
    await expect(page).toHaveTitle(/^\[\] /);
  });
});
