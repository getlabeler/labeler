import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * Cloudflare dashboard recipe on a realistic fixture (workspace tasks/site-data/cloudflare.md,
 * "Task: realistic test"). The rule is the documented Schema v1 rule; only the trigger host is
 * the mock host. Fixture: tests/mock-sites/site-cloudflare.
 * An undefined variable renders as "" (specs/04-action/spec.md), so `{{$ZONE}}` is empty on
 * account-level pages.
 */
const DASH = `http://dash.labeler.test:${BASE_PORT}`;
const PROD = '0123456789abcdef0123456789abcdef';
const SANDBOX = 'fedcba9876543210fedcba9876543210';
/** The 1 s live value check interval plus margin. */
const LIVE = { timeout: 3000 };

const RULE = {
  id: 'cloudflare-account-zone',
  name: 'Cloudflare: account and zone',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'dash.labeler.test' }],
  extractions: [
    { type: 'url', part: 'pathname', capture: { pattern: '^/([0-9a-f]{32})(?:/|$)', group: 1 }, targetVariable: 'ACCOUNT_ID' },
    { type: 'url', part: 'pathname', capture: { pattern: '^/[0-9a-f]{32}/([^/]*\\.[^/]+)', group: 1 }, targetVariable: 'ZONE' },
    { type: 'session-storage', key: 'cf_login_email', targetVariable: 'WHO' },
  ],
  transformations: [
    { id: 'account', operation: 'lookup', sourceVariable: 'ACCOUNT_ID', targetVariable: 'ACCOUNT', map: { '0123456789abcdef0123456789abcdef': 'Acme · Production', fedcba9876543210fedcba9876543210: 'Acme · Sandbox' }, default: 'Other account' },
  ],
  actions: [
    { type: 'banner', position: 'top', color: '#F38020', textColor: '#FFFFFF', text: 'CLOUDFLARE {{$ACCOUNT}} · {{$ZONE}} · {{$WHO}}', predicate: "$ACCOUNT == 'Acme · Production'" },
    { type: 'corner-badge', corner: 'bottom-right', color: '#2563EB', text: '{{$ACCOUNT}} {{$ZONE}}', predicate: "$ACCOUNT != 'Acme · Production' and defined $ACCOUNT_ID" },
    { type: 'browser-tab', mode: 'prefix', text: '[{{$ACCOUNT}}] ', predicate: 'defined $ACCOUNT_ID' },
  ],
};

const banner = (page: Page) => page.getByTestId('indicator-banner-top');
const badge = (page: Page) => page.getByTestId('indicator-corner-badge');

test.describe('Site fixture: Cloudflare dashboard', () => {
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

  test('the fixture writes the real storage shapes, including the decoy token', async ({ page }) => {
    await page.goto(`${DASH}/${PROD}/home`);
    const storage = await page.evaluate(() => ({
      session: sessionStorage.getItem('cf_login_email'),
      zaraz: localStorage.getItem('_zaraz_email'),
      bootstrap: localStorage.getItem('bootstrap-cache'),
    }));
    expect(storage.session).toBe('dev@example.com');
    expect(storage.zaraz).toBe('"dev@example.com"');
    expect(JSON.parse(storage.bootstrap!).atok).toMatch(/^PLACEHOLDER/);
    await expect(page).toHaveTitle('[Acme · Production] Account home | Acme Production | Cloudflare');
  });

  test('production account home: banner with the login email; the zone is empty', async ({ page }) => {
    await page.goto(`${DASH}/${PROD}/home`);
    await expect(banner(page)).toHaveText('CLOUDFLARE Acme · Production ·  · dev@example.com');
    await expect(badge(page)).toHaveCount(0);
    await expect(banner(page)).not.toContainText('PLACEHOLDER');
  });

  test('zone page: the zone shows; an account-level page gives an empty zone', async ({ page }) => {
    await page.goto(`${DASH}/${PROD}/example.com`);
    await expect(banner(page)).toHaveText('CLOUDFLARE Acme · Production · example.com · dev@example.com');
    await expect(page).toHaveTitle('[Acme · Production] Overview | example.com | Acme Production | Cloudflare');

    await page.goto(`${DASH}/${SANDBOX}/workers-and-pages`);
    await expect(badge(page)).toHaveText('Acme · Sandbox');
    await expect(badge(page)).not.toContainText('workers');
    await expect(page).toHaveTitle('[Acme · Sandbox] Workers & Pages | Acme Sandbox | Cloudflare');
    await expect(banner(page)).toHaveCount(0);
  });

  test('pushState from account home to a zone, to another account, and out of the account', async ({ page }) => {
    await page.goto(`${DASH}/${PROD}/home`);
    await expect(banner(page)).toHaveText('CLOUDFLARE Acme · Production ·  · dev@example.com');
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));

    await page.getByTestId('nav-zone').click();
    await expect(page.getByTestId('cf-path')).toHaveText(`/${PROD}/example.com`);
    await expect(banner(page)).toHaveText('CLOUDFLARE Acme · Production · example.com · dev@example.com', LIVE);

    await page.getByTestId('nav-switch-sandbox').click();
    await expect(badge(page)).toHaveText('Acme · Sandbox', LIVE);
    await expect(banner(page)).toHaveCount(0);
    await page.getByTestId('nav-zone').click();
    await expect(badge(page)).toHaveText('Acme · Sandbox example.com', LIVE);

    // Outside an account (no ID in the path): no badge and no tab prefix.
    await page.getByTestId('nav-profile').click();
    await expect(badge(page)).toHaveCount(0, LIVE);
    await expect(page).toHaveTitle('Profile | Cloudflare', LIVE);
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test('an unknown account ID gives "Other account"', async ({ page }) => {
    await page.goto(`${DASH}/${'a'.repeat(32)}/home`);
    await expect(badge(page)).toHaveText('Other account');
    await expect(page).toHaveTitle(/^\[Other account\] /);
  });

  test('missing cf_login_email (a new tab without the session copy): the email is empty', async ({ page }) => {
    await page.goto(`${DASH}/${PROD}/home`);
    await expect(banner(page)).toHaveText('CLOUDFLARE Acme · Production ·  · dev@example.com');
    await page.evaluate(() => sessionStorage.removeItem('cf_login_email'));
    await expect(banner(page)).toHaveText('CLOUDFLARE Acme · Production ·  ·', LIVE);
  });
});
