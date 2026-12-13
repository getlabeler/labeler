import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * Stripe dashboard recipe on a realistic fixture (workspace tasks/site-data/stripe.md, "Task:
 * realistic test"). The rule is the documented Schema v1 rule; only the trigger host is the
 * mock host. Fixture: tests/mock-sites/site-stripe (cookies from stripePageHeaders in
 * tests/server/site-fixtures.ts).
 */
const STRIPE = `http://stripe.labeler.test:${BASE_PORT}`;
const US = 'acct_1AAAAAAAAAAAAAAA';
const EU = 'acct_1BBBBBBBBBBBBBBB';
const LIVE_TEXT = (name: string) => `💸 LIVE — REAL MONEY · ${name}`;
/** The 1 s live value check interval plus margin. */
const LIVE = { timeout: 3000 };

const RULE = {
  id: 'stripe-mode-account',
  name: 'Stripe: live vs test, which account',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'stripe.labeler.test' }],
  extractions: [
    { type: 'url', part: 'pathname', capture: { pattern: '(?:^|/)(test)(?:/|$)', group: 1 }, defaultValue: 'live', targetVariable: 'MODE' },
    { type: 'url', part: 'pathname', capture: { pattern: '^/(acct_[A-Za-z0-9]+)(?:/|$)', group: 1 }, targetVariable: 'PATH_ACCT' },
    { type: 'cookie', key: 'merchant', capture: { pattern: '^(acct_[A-Za-z0-9]+)$', group: 1 }, targetVariable: 'COOKIE_ACCT' },
  ],
  transformations: [
    { id: 'acct', operation: 'coalesce', sourceVariable: 'PATH_ACCT', targetVariable: 'ACCT', others: ['COOKIE_ACCT'], skipEmpty: true },
    { id: 'account', operation: 'lookup', sourceVariable: 'ACCT', targetVariable: 'ACCOUNT', map: { acct_1AAAAAAAAAAAAAAA: 'Acme US', acct_1BBBBBBBBBBBBBBB: 'Acme EU' } },
  ],
  actions: [
    { type: 'banner', position: 'top', color: '#E02424', textColor: '#FFFFFF', text: '💸 LIVE — REAL MONEY · {{$ACCOUNT}}', predicate: "$MODE == 'live'" },
    { type: 'page-border', color: '#E02424', width: 4, predicate: "$MODE == 'live'" },
    { type: 'corner-badge', corner: 'bottom-right', color: '#16A34A', text: 'TEST · {{$ACCOUNT}}', predicate: "$MODE == 'test'" },
    { type: 'browser-tab', mode: 'prefix', text: '[{{$MODE}}] ' },
  ],
};

const banner = (page: Page) => page.getByTestId('indicator-banner-top');
const border = (page: Page) => page.getByTestId('indicator-border');
const badge = (page: Page) => page.getByTestId('indicator-corner-badge');

async function expectTest(page: Page, name: string, title: string, options = {}) {
  await expect(badge(page)).toHaveText(`TEST · ${name}`, options);
  await expect(page).toHaveTitle(title, options);
  await expect(banner(page)).toHaveCount(0, options);
  await expect(border(page)).toHaveCount(0, options);
}

async function expectLive(page: Page, name: string, title: string, options = {}) {
  await expect(banner(page)).toHaveText(LIVE_TEXT(name), options);
  await expect(border(page)).toHaveCount(1, options);
  await expect(page).toHaveTitle(title, options);
  await expect(badge(page)).toHaveCount(0, options);
}

test.describe('Site fixture: Stripe dashboard', () => {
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

  test('the fixture sets the readable merchant and user cookies', async ({ page, context }) => {
    await page.goto(`${STRIPE}/${US}/test/payments?merchant=${US}`);
    const jar = await context.cookies(STRIPE);
    expect(jar.find((c) => c.name === 'merchant')).toMatchObject({ value: US, httpOnly: false });
    expect(jar.find((c) => c.name === 'user')).toMatchObject({ value: 'usr_AAAAAAAAAAAAAA', httpOnly: false });
  });

  test('test mode after the account segment: test badge, no live banner or border', async ({ page }) => {
    await page.goto(`${STRIPE}/${US}/test/payments?merchant=${US}`);
    await expectTest(page, 'Acme US', '[test] Payments – Acme US – Stripe [Test]');
    await expect(badge(page)).not.toContainText('sk_test');
  });

  test('sandbox home (/acct_…/test, nothing after test) is test mode too', async ({ page }) => {
    await page.goto(`${STRIPE}/${US}/test?merchant=${US}`);
    await expectTest(page, 'Acme US', '[test] Home – Acme US – Stripe [Test]');
  });

  test('live mode: live banner and border', async ({ page }) => {
    await page.goto(`${STRIPE}/${US}/payments?merchant=${US}`);
    await expectLive(page, 'Acme US', '[live] Payments – Acme US – Stripe');
  });

  test('a second account: from the cookie when the dashboard adds the account, and on a page without one', async ({ page }) => {
    await page.goto(`${STRIPE}/test/payments?merchant=${EU}`);
    await expect(page).toHaveURL(new RegExp(`/${EU}/test/payments$`));
    await expectTest(page, 'Acme EU', '[test] Payments – Acme EU – Stripe [Test]');

    // No account segment in the path: coalesce falls back to the merchant cookie.
    await page.goto(`${STRIPE}/settings/user`);
    await expectLive(page, 'Acme EU', '[live] User settings – Acme EU – Stripe');
  });

  test('an account not in the map passes through as its raw ID', async ({ page }) => {
    await page.goto(`${STRIPE}/acct_1CCCCCCCCCCCCCCC/test/payments`);
    await expect(badge(page)).toHaveText('TEST · acct_1CCCCCCCCCCCCCCC');
  });

  test('switching test ↔ live with pushState updates without a reload', async ({ page }) => {
    await page.goto(`${STRIPE}/${US}/test/payments?merchant=${US}`);
    await expectTest(page, 'Acme US', '[test] Payments – Acme US – Stripe [Test]');
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));

    await page.getByTestId('btn-switch-live').click();
    await expect(page.getByTestId('stripe-path')).toHaveText(`/${US}/payments`);
    await expectLive(page, 'Acme US', '[live] Payments – Acme US – Stripe', LIVE);

    await page.getByTestId('nav-customers').click();
    await expectLive(page, 'Acme US', '[live] Customers – Acme US – Stripe', LIVE);

    await page.getByTestId('btn-switch-test').click();
    await expectTest(page, 'Acme US', '[test] Customers – Acme US – Stripe [Test]', LIVE);
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test('layout: the test badge stays clear of the fixed Sandbox top bar', async ({ page }) => {
    await page.goto(`${STRIPE}/${US}/test/payments?merchant=${US}`);
    await expect(badge(page)).toBeVisible();
    const bar = (await page.getByTestId('stripe-sandbox-bar').boundingBox())!;
    const b = (await badge(page).boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    // The bar's own button still works.
    await page.getByTestId('btn-switch-live').click();
    await expect(page.getByTestId('stripe-path')).toHaveText(`/${US}/payments`);
  });
});
