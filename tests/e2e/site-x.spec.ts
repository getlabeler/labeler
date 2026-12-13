import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * X (x.com) recipe on a realistic fixture (workspace tasks/site-data/x.md, "Task: realistic
 * test"). The rule is the documented Schema v1 rule; only the trigger host is the mock host.
 * Fixture: tests/mock-sites/site-x (cookies from tests/server/site-fixtures.ts).
 * Runs on Chromium and Firefox (browser-neutral helpers only).
 */
const X = `http://x.labeler.test:${BASE_PORT}`;
/** The 1 s live value check interval plus margin. */
const LIVE = { timeout: 3000 };
const BRAND = '1234567890123456789';
const PERSONAL = '9876543210987654321';

const RULE = {
  id: 'x-brand-account',
  name: 'X: signed-in account',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'x.labeler.test' }],
  extractions: [
    { type: 'cookie', key: 'twid', capture: { pattern: '^u=(\\d+)$', group: 1 }, defaultValue: '', targetVariable: 'X_ID' },
  ],
  transformations: [
    {
      id: 'handle',
      operation: 'lookup',
      sourceVariable: 'X_ID',
      targetVariable: 'HANDLE',
      map: { '1234567890123456789': '@BrandAccount', '9876543210987654321': '@personal' },
      default: 'unknown account',
    },
  ],
  actions: [
    { type: 'banner', position: 'top', color: '#7C3AED', textColor: '#FFFFFF', text: 'POSTING AS {{$HANDLE}}', predicate: "$HANDLE == '@BrandAccount'" },
    { type: 'browser-tab', mode: 'prefix', text: '[{{$HANDLE}}] ' },
  ],
};

const banner = (page: Page) => page.getByTestId('indicator-banner-top');

async function box(page: Page, testId: string) {
  const b = await page.getByTestId(testId).boundingBox();
  if (!b) throw new Error(`No bounding box for ${testId}`);
  return b;
}

test.describe('Site fixture: X', () => {
  let pageErrors: Error[];

  test.beforeEach(async ({ page, seedConfigurations }) => {
    pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e));
    await seedConfigurations([RULE]);
  });

  test.afterEach(() => {
    if (test.info().status === 'skipped') return;
    expect(pageErrors).toEqual([]);
  });

  test('the fixture copies the real cookie shapes: URL-encoded twid, HttpOnly auth_token, decoys', async ({ page, context }) => {
    await page.goto(`${X}/home?as=${BRAND}`);
    const jar = await context.cookies(X);
    const byName = (n: string) => jar.find((c) => c.name === n);
    expect(byName('twid')?.value).toBe(`u%3D${BRAND}`);
    expect(byName('twid')?.httpOnly).toBe(false);
    expect(byName('auth_token')?.httpOnly).toBe(true);
    const documentCookie = await page.evaluate(() => document.cookie);
    expect(documentCookie).toContain(`twid=u%3D${BRAND}`);
    expect(documentCookie).not.toContain('auth_token');
    for (const decoy of ['ct0=', 'gt=', 'guest_id=', 'lang=en']) expect(documentCookie).toContain(decoy);
  });

  test('brand ID: the banner and the tab prefix show the mapped handle', async ({ page }) => {
    await page.goto(`${X}/home?as=${BRAND}`);
    await expect(banner(page)).toHaveText('POSTING AS @BrandAccount');
    await expect(page).toHaveTitle('[@BrandAccount] Home / X');
  });

  test('another mapped ID: no banner, the tab prefix names the account', async ({ page }) => {
    await page.goto(`${X}/home?as=${PERSONAL}`);
    await expect(page).toHaveTitle('[@personal] Home / X');
    await expect(banner(page)).toHaveCount(0);
  });

  test('an unmapped ID and no twid cookie give "unknown account" and no banner', async ({ page }) => {
    await page.goto(`${X}/home?as=1111111111111111111`);
    await expect(page).toHaveTitle('[unknown account] Home / X');
    await expect(banner(page)).toHaveCount(0);

    await page.goto(`${X}/home?signout=1`);
    expect(await page.evaluate(() => document.cookie)).not.toContain('twid=');
    await expect(page).toHaveTitle('[unknown account] Home / X');
    await expect(banner(page)).toHaveCount(0);
  });

  test('an account switch (new twid cookie) updates the label without a reload', async ({ page }) => {
    await page.goto(`${X}/home?as=${BRAND}`);
    await expect(banner(page)).toHaveText('POSTING AS @BrandAccount');
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));

    await page.getByTestId(`btn-switch-account-${PERSONAL}`).click();
    await expect(page).toHaveTitle('[@personal] Home / X', LIVE);
    await expect(banner(page)).toHaveCount(0, LIVE);

    await page.getByTestId(`btn-switch-account-${BRAND}`).click();
    await expect(banner(page)).toHaveText('POSTING AS @BrandAccount', LIVE);
    await expect(page).toHaveTitle('[@BrandAccount] Home / X', LIVE);
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test('the tab prefix survives the app title rewrite and an (N) unread count', async ({ page }) => {
    await page.goto(`${X}/home?as=${BRAND}`);
    await expect(page).toHaveTitle('[@BrandAccount] Home / X');

    await page.getByTestId('btn-unread-3').click();
    await expect(page).toHaveTitle('[@BrandAccount] (3) Home / X');
    await page.getByTestId('nav-notifications').click();
    await expect(page).toHaveTitle('[@BrandAccount] (3) Notifications / X');
    await page.getByTestId('btn-unread-0').click();
    await expect(page).toHaveTitle('[@BrandAccount] Notifications / X');
  });

  test('pushState navigation to /compose/post and back keeps the label', async ({ page }) => {
    await page.goto(`${X}/home?as=${BRAND}`);
    await expect(banner(page)).toHaveText('POSTING AS @BrandAccount');

    await page.getByTestId('nav-post').click();
    await expect(page.getByTestId('x-route')).toHaveText('/compose/post');
    await expect(page.getByTestId('x-composer')).toBeVisible();
    await expect(banner(page)).toHaveText('POSTING AS @BrandAccount');
    await expect(page).toHaveTitle('[@BrandAccount] Home / X');

    // Escape closes the composer and goes back (popstate).
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('x-route')).toHaveText('/home');
    await expect(page.getByTestId('x-composer')).toBeHidden();

    await page.getByTestId('nav-profile').click();
    await expect(page.getByTestId('x-route')).toHaveText('/BrandAccount');
    await expect(page).toHaveTitle('[@BrandAccount] Brand Account (@BrandAccount) / X');
    await expect(banner(page)).toHaveText('POSTING AS @BrandAccount');

    await page.goBack();
    await expect(page.getByTestId('x-route')).toHaveText('/home');
    await expect(banner(page)).toHaveText('POSTING AS @BrandAccount');
    await expect(page).toHaveTitle('[@BrandAccount] Home / X');
  });

  test('layout: the push-content banner sits above the fixed left navigation and search bar', async ({ page }) => {
    await page.setViewportSize({ width: 1613, height: 1000 });
    await page.goto(`${X}/home?as=${BRAND}`);
    await expect(banner(page)).toBeVisible();
    const b = await banner(page).boundingBox();
    const bannerBottom = b!.y + b!.height;

    await expect.poll(async () => (await box(page, 'x-left-nav')).y).toBeGreaterThanOrEqual(bannerBottom - 0.5);
    await expect.poll(async () => (await box(page, 'x-search')).y).toBeGreaterThanOrEqual(bannerBottom - 0.5);
    expect((await box(page, 'x-logo')).y).toBeGreaterThanOrEqual(bannerBottom - 0.5);
    expect((await box(page, 'x-timeline-header')).y).toBeGreaterThanOrEqual(bannerBottom - 0.5);

    // The sticky header and the fixed bars stay below the banner after a scroll.
    await page.mouse.move(600, 500);
    await page.mouse.wheel(0, 800);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect.poll(async () => (await box(page, 'x-timeline-header')).y).toBeGreaterThanOrEqual(bannerBottom - 0.5);
    expect((await box(page, 'x-search')).y).toBeGreaterThanOrEqual(bannerBottom - 0.5);
  });
});
