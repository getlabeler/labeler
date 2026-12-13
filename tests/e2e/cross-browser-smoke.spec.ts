import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Cross-browser smoke test. It runs once per browser project (chromium, msedge, firefox)
 * and checks only the core user path, not deep logic:
 * the side panel UI loads, a domain trigger matches (and ignores another host), an
 * extractor feeds the banner text, and the banner, corner badge and tab title render.
 * Tab groups are out of scope here: the Chromium-only specs cover them.
 */

const CONFIG = {
  id: 'smoke-prod',
  name: 'Smoke Prod',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'app.labeler.test' }],
  extractions: [{ type: 'query', targetVariable: 'ENV', key: 'env' }],
  actions: [
    { type: 'banner', position: 'top', color: '#b91c1c', text: 'ENV: {{$ENV}}' },
    { type: 'corner-badge', text: 'SMOKE', color: '#F57C00', textColor: '#FFFFFF', corner: 'top-right' },
    { type: 'browser-tab', text: '[SMOKE]', mode: 'prefix', color: 'red' },
  ],
};

const MATCHING_URL = `http://app.labeler.test:${BASE_PORT}/?env=production`;
const OTHER_HOST_URL = `http://mpa.labeler.test:${BASE_PORT}/?env=production`;

test.describe('Cross-browser smoke', () => {
  test.beforeEach(async ({ seedConfigurations }) => {
    await seedConfigurations([CONFIG]);
  });

  test('the side panel loads and lists the seeded configuration', async ({ openExtensionPage }) => {
    // Browser-neutral driver: Playwright cannot drive moz-extension pages in Firefox.
    const panel = await openExtensionPage('index.html');
    const query = (testId: string) => `document.querySelector('[data-testid="${testId}"]')`;
    await expect.poll(() => panel.evaluate<boolean>(`!!${query('btn-header-manage')}`)).toBe(true);
    expect(await panel.evaluate<string>('document.title')).toBe('Labeler');
    await panel.evaluate(`${query('btn-header-manage')}.click()`);
    await expect.poll(() => panel.evaluate<boolean>(`!!${query('view-manage')}`)).toBe(true);
    await expect
      .poll(() => panel.evaluate<string | null>(`${query(`config-card-${CONFIG.id}`)}?.textContent ?? null`))
      .toContain(CONFIG.name);
  });

  test('a matching domain shows the banner with the extracted value and the corner badge', async ({ page }) => {
    await page.goto(MATCHING_URL);
    const banner = page.locator('[data-testid="indicator-banner-top"]');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('ENV: production');
    await expect(page.locator('[data-testid="indicator-corner-badge"]')).toContainText('SMOKE');
  });

  test('a matching domain prefixes the tab title', async ({ page }) => {
    await page.goto(MATCHING_URL);
    await expect(page).toHaveTitle(/^\[SMOKE\]/);
  });

  test('another host does not match', async ({ page }) => {
    await page.goto(OTHER_HOST_URL);
    // Wait until the page is idle, so the content script has had its chance to run.
    await page.waitForLoadState('load');
    await page.waitForTimeout(1000);
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="indicator-corner-badge"]')).toHaveCount(0);
    await expect(page).not.toHaveTitle(/^\[SMOKE\]/);
  });
});
