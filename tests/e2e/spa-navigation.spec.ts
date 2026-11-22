import { test, expect, BASE_PORT } from './fixtures/extension';

test.describe('Pipeline SPA Navigation & Client-Side Routing', () => {
  test('updates visual indicators on pushState navigation without hard reload (spa.labeler.test)', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      {
        id: 'test-spa-route',
        name: 'SPA Org Route Match',
        enabled: true,
        triggers: [
          { type: 'regex', match: `^http:\\/\\/spa\\.labeler\\.test:${BASE_PORT}\\/org\\/([a-z]+)\\/env\\/([a-z]+)$` }
        ],
        actions: [
          {
            type: 'banner',
            position: 'top',
            text: 'ACTIVE ORG DETECTED'
          }
        ]
      }
    ]);

    // Navigate to SPA root
    await page.goto(`http://spa.labeler.test:${BASE_PORT}/dashboard`);
    await expect(page.locator('#view-title')).toHaveText('Route: /dashboard');

    // Click client-side navigation button (triggers pushState)
    await page.click('button:has-text("Org Alpha (Prod)")');

    // Verify client-side route updated
    await expect(page.locator('#current-path')).toHaveText('/org/alpha/env/prod');
  });
});
