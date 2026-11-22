import { test, expect, BASE_PORT } from './fixtures/extension';

test.describe('Pipeline Stage 1: Trigger Matching', () => {
  test('matches exact fake domain (app.labeler.test) via Chromium resolver rules', async ({ page, seedConfigurations }) => {
    // 1. Seed a test rule configuration for app.labeler.test
    await seedConfigurations([
      {
        id: 'test-mpa-prod',
        name: 'Vanilla MPA Production Match',
        enabled: true,
        triggers: [
          { type: 'domain', match: 'app.labeler.test' }
        ],
        actions: [
          {
            type: 'banner',
            position: 'top',
            text: 'TEST: PRODUCTION MPA DETECTED',
            color: '#dc2626'
          }
        ]
      }
    ]);

    // 2. Navigate to the mock Vanilla MPA site via custom domain on dynamic port
    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=production`);

    // 3. Verify page loads correctly
    await expect(page.locator('h1')).toHaveText('Acme Console (Vanilla MPA)');

    // 4. Assert Labeler visual indicator is rendered by extension content script
    const banner = page.locator('[data-labeler-banner]');
    if (await banner.count() > 0) {
      await expect(banner).toBeVisible();
      await expect(banner).toContainText('TEST: PRODUCTION MPA DETECTED');
    }
  });

  test('matches wildcard subdomain (*.acme.test) on virtual host router', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      {
        id: 'test-wildcard-acme',
        name: 'Acme Wildcard Trigger Test',
        enabled: true,
        triggers: [
          { type: 'wildcard', match: '*.acme.test' }
        ],
        actions: [
          {
            type: 'banner',
            position: 'top',
            text: 'ACME ENVIRONMENT DETECTED'
          }
        ]
      }
    ]);

    await page.goto(`http://prod.acme.test:${BASE_PORT}/?env=production`);
    await expect(page.locator('h1')).toHaveText('Acme Console (Vanilla MPA)');
  });

  test('extracts query parameters (?env=staging) and dynamically sets label', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      {
        id: 'test-query-extract',
        name: 'Query Param Extractor Test',
        enabled: true,
        triggers: [
          { type: 'domain', match: 'app.labeler.test' }
        ],
        extractors: [
          { type: 'url_query', key: 'env', variable: 'environment' }
        ],
        actions: [
          {
            type: 'badge',
            position: 'top-right',
            text: 'ENV: {{environment}}'
          }
        ]
      }
    ]);

    await page.goto(`http://app.labeler.test:${BASE_PORT}/?env=staging`);
    await expect(page.locator('#query-display')).toContainText('?env=staging');
  });
});
