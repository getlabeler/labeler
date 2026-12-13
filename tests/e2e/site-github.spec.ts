import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * GitHub recipe on a realistic fixture (workspace tasks/site-data/github.md, "Task: realistic
 * test"). The rule is the documented Schema v1 rule; only the trigger host is the mock host.
 * Fixture: tests/mock-sites/site-github (head meta rendered by githubRender in
 * tests/server/site-fixtures.ts).
 */
const GH = `http://github.labeler.test:${BASE_PORT}`;
/** The 1 s live value check interval plus margin. */
const LIVE = { timeout: 3000 };
const WARNING = 'You are signed in as janedoe (personal) on an acme repository';

const RULE = {
  id: 'github-identity',
  name: 'GitHub: which account am I?',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'github.labeler.test' }],
  extractions: [
    { type: 'meta', key: 'user-login', targetVariable: 'WHO' },
    { type: 'meta', key: 'octolytics-dimension-user_login', targetVariable: 'OWNER' },
  ],
  transformations: [
    { id: 'kind', operation: 'lookup', sourceVariable: 'WHO', targetVariable: 'KIND', map: { 'jane-acme': 'WORK', janedoe: 'PERSONAL' }, default: 'OTHER' },
  ],
  actions: [
    { type: 'banner', position: 'top', color: '#E02424', textColor: '#FFFFFF', text: 'You are signed in as {{$WHO}} (personal) on an acme repository', predicate: "$KIND == 'PERSONAL' and $OWNER == 'acme'" },
    { type: 'corner-badge', corner: 'bottom-left', color: '#2563EB', text: 'WORK · {{$WHO}}', predicate: "$KIND == 'WORK'" },
    { type: 'corner-badge', corner: 'bottom-left', color: '#6B7280', text: 'PERSONAL · {{$WHO}}', predicate: "$KIND == 'PERSONAL'" },
    { type: 'browser-tab', mode: 'prefix', text: '[{{$KIND}}] ', predicate: "$KIND != 'OTHER'" },
  ],
};

const banner = (page: Page) => page.getByTestId('indicator-banner-top');
const badge = (page: Page) => page.getByTestId('indicator-corner-badge');
const metaContent = (page: Page, name: string) =>
  page.evaluate((n) => document.head.querySelector(`meta[name="${n}"]`)?.getAttribute('content') ?? null, name);

test.describe('Site fixture: GitHub', () => {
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

  test('personal login on a work-owner repo: warning banner, personal badge, tab prefix', async ({ page }) => {
    await page.goto(`${GH}/acme/payments?login=janedoe`);
    expect(await metaContent(page, 'current-repo-nwo')).toBe('acme/payments');
    expect(await metaContent(page, 'visitor-hmac')).toMatch(/^f+$/);
    await expect(banner(page)).toHaveText(WARNING);
    await expect(badge(page)).toHaveText('PERSONAL · janedoe');
    await expect(page).toHaveTitle('[PERSONAL] acme/payments: Placeholder repository');
  });

  test('work login: work badge, no warning', async ({ page }) => {
    await page.goto(`${GH}/acme/payments?login=jane-acme`);
    await expect(badge(page)).toHaveText('WORK · jane-acme');
    await expect(page).toHaveTitle('[WORK] acme/payments: Placeholder repository');
    await expect(banner(page)).toHaveCount(0);
  });

  test('signed out (no user-login) and an unmapped login show nothing', async ({ page }) => {
    for (const query of ['signout=1', 'login=someone-else']) {
      await page.goto(`${GH}/acme/payments?${query}`);
      await expect(page).toHaveTitle('acme/payments: Placeholder repository');
      await page.waitForTimeout(500);
      await expect(banner(page)).toHaveCount(0);
      await expect(badge(page)).toHaveCount(0);
      await expect(page).toHaveTitle('acme/payments: Placeholder repository');
    }
    expect(await metaContent(page, 'user-login')).toBe('someone-else');
  });

  test('dashboard (no repo meta): badge only', async ({ page }) => {
    await page.goto(`${GH}/?login=janedoe`);
    await expect(badge(page)).toHaveText('PERSONAL · janedoe');
    await expect(page).toHaveTitle('[PERSONAL] GitHub');
    await expect(banner(page)).toHaveCount(0);
  });

  test('soft navigation between owners swaps the head meta and updates the owner and the banner', async ({ page }) => {
    await page.goto(`${GH}/janedoe/dotfiles?login=janedoe`);
    await expect(badge(page)).toHaveText('PERSONAL · janedoe');
    await expect(banner(page)).toHaveCount(0);
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));

    await page.getByTestId('link-acme-payments').click();
    await expect(page.getByTestId('gh-page')).toHaveText('acme/payments');
    await expect(banner(page)).toHaveText(WARNING, LIVE);
    await expect(page).toHaveTitle('[PERSONAL] acme/payments: Placeholder repository', LIVE);

    await page.getByTestId('link-octo-org-website').click();
    await expect(page.getByTestId('gh-page')).toHaveText('octo-org/website');
    await expect(banner(page)).toHaveCount(0, LIVE);
    await expect(badge(page)).toHaveText('PERSONAL · janedoe');

    await page.goBack();
    await expect(page.getByTestId('gh-page')).toHaveText('acme/payments');
    await expect(banner(page)).toHaveText(WARNING, LIVE);
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test('a full page load to Issues keeps the label', async ({ page }) => {
    await page.goto(`${GH}/acme/payments?login=janedoe`);
    await expect(banner(page)).toHaveText(WARNING);
    await page.getByTestId('link-acme-payments-issues').click();
    await page.waitForURL(/\/acme\/payments\/issues$/);
    expect(await metaContent(page, 'route-pattern')).toBe('/:user_id/:repository/issues(.:format)');
    await expect(banner(page)).toHaveText(WARNING);
    await expect(page).toHaveTitle('[PERSONAL] Issues · acme/payments');
  });
});
