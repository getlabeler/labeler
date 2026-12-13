import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * Facebook recipe on a realistic fixture (workspace tasks/site-data/facebook.md, "Task:
 * realistic test"). The rule is the documented Schema v1 rule; only the trigger host is the
 * mock host (`includeSubdomains` stays, so www. matches). Fixture: tests/mock-sites/site-facebook.
 */
const FB = `http://www.facebook.labeler.test:${BASE_PORT}`;
/** The 1 s live value check interval plus margin. */
const LIVE = { timeout: 3000 };

const RULE = {
  id: 'facebook-account',
  name: 'Facebook: which account',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'facebook.labeler.test', includeSubdomains: true }],
  extractions: [{ type: 'cookie', key: 'c_user', capture: { pattern: '^(\\d+)$', group: 1 }, targetVariable: 'FB_ID' }],
  transformations: [
    { id: 'who', operation: 'lookup', sourceVariable: 'FB_ID', targetVariable: 'WHO', map: { '1000000001': 'Brand admin', '1000000002': 'Personal' }, default: 'Unknown account' },
  ],
  actions: [
    { type: 'banner', position: 'top', color: '#1877F2', textColor: '#FFFFFF', text: 'FACEBOOK · {{$WHO}}', predicate: "$WHO == 'Brand admin'" },
    { type: 'browser-tab', mode: 'prefix', text: '[{{$WHO}}] ', predicate: 'defined $FB_ID' },
  ],
};

const banner = (page: Page) => page.getByTestId('indicator-banner-top');

test.describe('Site fixture: Facebook', () => {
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

  test('the fixture copies the cookie shapes: readable c_user, decoys, HttpOnly xs', async ({ page, context }) => {
    await page.goto(`${FB}/?as=1000000001`);
    const jar = await context.cookies(FB);
    expect(jar.find((c) => c.name === 'c_user')).toMatchObject({ value: '1000000001', httpOnly: false });
    expect(jar.find((c) => c.name === 'xs')?.httpOnly).toBe(true);
    const documentCookie = await page.evaluate(() => document.cookie);
    expect(documentCookie).not.toContain('xs=');
    for (const name of ['c_user=', 'presence=', 'wd=']) expect(documentCookie).toContain(name);
  });

  test('brand ID: banner and tab prefix', async ({ page }) => {
    await page.goto(`${FB}/?as=1000000001`);
    await expect(banner(page)).toHaveText('FACEBOOK · Brand admin');
    await expect(page).toHaveTitle('[Brand admin] (2) Facebook');
  });

  test('another ID: no banner; an unmapped ID: the default', async ({ page }) => {
    await page.goto(`${FB}/?as=1000000002`);
    await expect(page).toHaveTitle('[Personal] (2) Facebook');
    await expect(banner(page)).toHaveCount(0);

    await page.goto(`${FB}/?as=1000000099`);
    await expect(page).toHaveTitle('[Unknown account] (2) Facebook');
    await expect(banner(page)).toHaveCount(0);
  });

  test('no c_user cookie (signed out): no banner and no tab prefix', async ({ page }) => {
    await page.goto(`${FB}/?signout=1`);
    expect(await page.evaluate(() => document.cookie)).not.toContain('c_user=');
    await expect(page).toHaveTitle('(2) Facebook');
    await page.waitForTimeout(500);
    await expect(banner(page)).toHaveCount(0);
    await expect(page).toHaveTitle('(2) Facebook');
  });

  test('a cookie change updates the label without a reload; the prefix survives a title change', async ({ page }) => {
    await page.goto(`${FB}/?as=1000000002`);
    await expect(page).toHaveTitle('[Personal] (2) Facebook');

    await page.getByTestId('btn-switch-account-1000000001').click();
    await expect(banner(page)).toHaveText('FACEBOOK · Brand admin', LIVE);
    await expect(page).toHaveTitle('[Brand admin] (2) Facebook', LIVE);

    await page.getByTestId('btn-notifications-0').click();
    await expect(page).toHaveTitle('[Brand admin] Facebook');

    await page.getByTestId('btn-switch-account-1000000002').click();
    await expect(banner(page)).toHaveCount(0, LIVE);
    await expect(page).toHaveTitle('[Personal] Facebook', LIVE);
  });
});
