import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Client-side (SPA) routing must re-evaluate configurations without a reload.
 *
 * The page calls `history.pushState` / `history.replaceState` in the MAIN world. The content
 * script runs in an ISOLATED world, so wrapping `history.pushState` there never sees the page's
 * calls. These tests assert the rendered indicators (not only the mock site's own route text),
 * so they fail when the content script misses a client-side URL change.
 */

const SPA_ORIGIN = `http://spa.labeler.test:${BASE_PORT}`;
const ORG_ROUTE_REGEX = `^http:\\/\\/spa\\.labeler\\.test:${BASE_PORT}\\/org\\/([a-z]+)\\/env\\/([a-z]+)$`;
const BANNER_TEXT = 'ACTIVE ORG DETECTED';
const BANNER = '[data-testid="indicator-banner-top"]';

function orgRouteConfig(actions: unknown[]) {
  return {
    id: 'test-spa-route',
    name: 'SPA Org Route Match',
    enabled: true,
    triggers: [{ type: 'regex', pattern: ORG_ROUTE_REGEX }],
    actions,
  };
}

const bannerAction = { type: 'banner', position: 'top', text: BANNER_TEXT };

test.describe('Pipeline SPA Navigation & Client-Side Routing', () => {
  test('shows the banner after pushState navigation into a matching route (spa.labeler.test)', async ({
    page,
    seedConfigurations,
  }) => {
    await seedConfigurations([orgRouteConfig([bannerAction])]);

    await page.goto(`${SPA_ORIGIN}/dashboard`);
    await expect(page.locator('#view-title')).toHaveText('Route: /dashboard');
    // The initial evaluation runs; /dashboard does not match the regex.
    await page.waitForTimeout(300);
    await expect(page.locator(BANNER)).toHaveCount(0);

    // Client-side navigation (page calls history.pushState in the main world).
    await page.click('button:has-text("Org Alpha (Prod)")');
    await expect(page.locator('#current-path')).toHaveText('/org/alpha/env/prod');

    const banner = page.locator(BANNER);
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(BANNER_TEXT);
  });

  test('removes the banner after pushState navigation to a non-matching route', async ({
    page,
    seedConfigurations,
  }) => {
    await seedConfigurations([orgRouteConfig([bannerAction])]);

    // Full page load directly into a matching route.
    await page.goto(`${SPA_ORIGIN}/org/alpha/env/prod`);
    await expect(page.locator('#current-path')).toHaveText('/org/alpha/env/prod');
    await expect(page.locator(BANNER)).toBeVisible();
    await expect(page.locator(BANNER)).toContainText(BANNER_TEXT);

    await page.click('button:has-text("Dashboard")');
    await expect(page.locator('#current-path')).toHaveText('/dashboard');

    await expect(page.locator(BANNER)).toHaveCount(0);
  });

  test('updates the banner on replaceState navigation in both directions', async ({
    page,
    seedConfigurations,
  }) => {
    await seedConfigurations([orgRouteConfig([bannerAction])]);

    await page.goto(`${SPA_ORIGIN}/dashboard`);
    await expect(page.locator('#view-title')).toHaveText('Route: /dashboard');
    await page.waitForTimeout(300);
    await expect(page.locator(BANNER)).toHaveCount(0);

    await page.click('[data-testid="btn-replace-beta"]');
    await expect(page.locator('#current-path')).toHaveText('/org/beta/env/staging');
    await expect(page.locator(BANNER)).toBeVisible();
    await expect(page.locator(BANNER)).toContainText(BANNER_TEXT);

    await page.click('[data-testid="btn-replace-home"]');
    await expect(page.locator('#current-path')).toHaveText('/dashboard');
    await expect(page.locator(BANNER)).toHaveCount(0);
  });

  test('re-evaluates on back/forward (popstate) after pushState navigation', async ({
    page,
    seedConfigurations,
  }) => {
    await seedConfigurations([orgRouteConfig([bannerAction])]);

    await page.goto(`${SPA_ORIGIN}/org/alpha/env/prod`);
    await expect(page.locator(BANNER)).toBeVisible();

    await page.click('button:has-text("Dashboard")');
    await expect(page.locator('#current-path')).toHaveText('/dashboard');
    await expect(page.locator(BANNER)).toHaveCount(0);

    await page.goBack();
    await expect(page.locator('#current-path')).toHaveText('/org/alpha/env/prod');
    await expect(page.locator(BANNER)).toBeVisible();

    await page.goForward();
    await expect(page.locator('#current-path')).toHaveText('/dashboard');
    await expect(page.locator(BANNER)).toHaveCount(0);
  });

  test('applies and clears a browser-tab prefix on SPA route changes', async ({ page, seedConfigurations }) => {
    await seedConfigurations([orgRouteConfig([{ type: 'browser-tab', mode: 'prefix', text: '[PROD]' }])]);

    await page.goto(`${SPA_ORIGIN}/dashboard`);
    await expect(page).toHaveTitle('Cloud Portal - /dashboard');

    await page.click('button:has-text("Org Alpha (Prod)")');
    await expect(page.locator('#current-path')).toHaveText('/org/alpha/env/prod');
    await expect(page).toHaveTitle('[PROD] Cloud Portal - /org/alpha/env/prod');

    await page.click('button:has-text("Dashboard")');
    await expect(page.locator('#current-path')).toHaveText('/dashboard');
    await expect(page).toHaveTitle('Cloud Portal - /dashboard');
  });

  test('re-applies the browser-tab prefix when the page sets the title twice in a row', async ({
    page,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'test-title-race',
        name: 'Title race',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'spa.labeler.test' }],
        actions: [{ type: 'browser-tab', mode: 'prefix', text: '[ADM]' }],
      },
    ]);

    await page.goto(`${SPA_ORIGIN}/`);
    await expect(page).toHaveTitle('[ADM] Cloud Portal - /');

    // SPA routers often set a temporary title and then the real one. The timer runs after the
    // observer's microtask, so the second write lands right after Labeler's own write.
    await page.evaluate(async () => {
      document.title = 'Loading...';
      await new Promise((resolve) => setTimeout(resolve, 0));
      document.title = 'Final';
    });

    await expect(page).toHaveTitle('[ADM] Final', { timeout: 1000 });
    // The label stays, and Labeler's own write does not stack it.
    await page.waitForTimeout(500);
    await expect(page).toHaveTitle('[ADM] Final');
  });
});
