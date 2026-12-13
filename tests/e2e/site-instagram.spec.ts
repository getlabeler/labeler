import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * Instagram recipe on a realistic fixture (workspace tasks/site-data/instagram.md, "Task:
 * realistic test"). The rule is the documented Schema v1 rule; only the trigger host is the
 * mock host (`includeSubdomains` stays, so www. matches). Fixture: tests/mock-sites/site-instagram.
 */
const IG = `http://www.instagram.labeler.test:${BASE_PORT}`;
/** The 1 s live value check interval plus margin. */
const LIVE = { timeout: 3000 };

const RULE = {
  id: 'instagram-account',
  name: 'Instagram: which account',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'instagram.labeler.test', includeSubdomains: true }],
  extractions: [{ type: 'cookie', key: 'ds_user_id', capture: { pattern: '^(\\d+)$', group: 1 }, targetVariable: 'IG_ID' }],
  transformations: [
    { id: 'who', operation: 'lookup', sourceVariable: 'IG_ID', targetVariable: 'WHO', map: { '10000001': '@brand', '10000002': '@personal' }, default: 'unknown account' },
  ],
  actions: [
    { type: 'banner', position: 'top', color: '#C13584', textColor: '#FFFFFF', text: 'POSTING AS {{$WHO}} · OFFICIAL BRAND', predicate: "$WHO == '@brand'" },
    { type: 'browser-tab', mode: 'prefix', text: '[{{$WHO}}] ', predicate: 'defined $IG_ID' },
  ],
};

const banner = (page: Page) => page.getByTestId('indicator-banner-top');

test.describe('Site fixture: Instagram', () => {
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

  test('the fixture copies the cookie shapes: readable ds_user_id, decoys, HttpOnly sessionid', async ({ page, context }) => {
    await page.goto(`${IG}/?as=10000001`);
    const jar = await context.cookies(IG);
    expect(jar.find((c) => c.name === 'ds_user_id')).toMatchObject({ value: '10000001', httpOnly: false });
    expect(jar.find((c) => c.name === 'sessionid')?.httpOnly).toBe(true);
    const documentCookie = await page.evaluate(() => document.cookie);
    expect(documentCookie).not.toContain('sessionid=');
    for (const name of ['ds_user_id=', 'csrftoken=', 'wd=']) expect(documentCookie).toContain(name);
  });

  test('brand ID: banner and tab prefix', async ({ page }) => {
    await page.goto(`${IG}/?as=10000001`);
    await expect(banner(page)).toHaveText('POSTING AS @brand · OFFICIAL BRAND');
    await expect(page).toHaveTitle('[@brand] (1) Instagram');
    await expect(banner(page)).not.toContainText('PLACEHOLDER');
  });

  test('an account switch (cookie change) updates the label without a reload', async ({ page }) => {
    await page.goto(`${IG}/?as=10000001`);
    await expect(banner(page)).toBeVisible();
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));

    await page.getByTestId('btn-switch-account-10000002').click();
    await expect(banner(page)).toHaveCount(0, LIVE);
    await expect(page).toHaveTitle('[@personal] (1) Instagram', LIVE);

    await page.getByTestId('btn-switch-account-10000001').click();
    await expect(banner(page)).toHaveText('POSTING AS @brand · OFFICIAL BRAND', LIVE);
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test('no ds_user_id cookie: no banner and no prefix; an unmapped ID: the default', async ({ page }) => {
    await page.goto(`${IG}/?signout=1`);
    await expect(page).toHaveTitle('(1) Instagram');
    await page.waitForTimeout(500);
    await expect(banner(page)).toHaveCount(0);
    await expect(page).toHaveTitle('(1) Instagram');

    await page.goto(`${IG}/?as=10000099`);
    await expect(page).toHaveTitle('[unknown account] (1) Instagram');
    await expect(banner(page)).toHaveCount(0);
  });
});
