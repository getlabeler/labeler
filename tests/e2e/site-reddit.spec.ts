import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * Reddit recipe on a realistic fixture (workspace tasks/site-data/reddit.md, "Task: realistic
 * test"). The rule is the documented Schema v1 rule; only the trigger host is the mock host
 * (`includeSubdomains` stays, so www. matches). Fixture: tests/mock-sites/site-reddit.
 */
const REDDIT = `http://www.reddit.labeler.test:${BASE_PORT}`;
const TITLE = 'Reddit - The heart of the internet';
/** The 1 s live value check interval plus margin. */
const LIVE = { timeout: 3000 };

const RULE = {
  id: 'reddit-account',
  name: 'Reddit: which account',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'reddit.labeler.test', includeSubdomains: true }],
  extractions: [
    { type: 'local-storage', key: 'loggedInUserId', capture: { pattern: '^t2_([a-z0-9]+)$', group: 1 }, targetVariable: 'REDDIT_ID' },
  ],
  transformations: [
    { id: 'who', operation: 'lookup', sourceVariable: 'REDDIT_ID', targetVariable: 'WHO', map: { abc12: 'u/BrandAccount', xyz98: 'u/personal' }, default: 'unknown account' },
  ],
  actions: [
    { type: 'banner', position: 'top', color: '#FF4500', textColor: '#FFFFFF', text: 'POSTING AS {{$WHO}} · OFFICIAL BRAND', predicate: "$WHO == 'u/BrandAccount'" },
    { type: 'browser-tab', mode: 'prefix', text: '[{{$WHO}}] ', predicate: 'defined $REDDIT_ID' },
  ],
};

const banner = (page: Page) => page.getByTestId('indicator-banner-top');

test.describe('Site fixture: Reddit', () => {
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

  test('the fixture copies the shapes: loggedInUserId, decoy token and cookies, HttpOnly session', async ({ page, context }) => {
    await page.goto(`${REDDIT}/?as=t2_abc12`);
    const storage = await page.evaluate(() => ({ id: localStorage.getItem('loggedInUserId'), chat: localStorage.getItem('chat:access-token') }));
    expect(storage.id).toBe('t2_abc12');
    expect(JSON.parse(storage.chat!).token).toMatch(/^PLACEHOLDER/);
    expect((await context.cookies(REDDIT)).find((c) => c.name === 'reddit_session')?.httpOnly).toBe(true);
    const documentCookie = await page.evaluate(() => document.cookie);
    expect(documentCookie).toContain('csrf_token=');
    expect(documentCookie).not.toContain('reddit_session');
  });

  test('brand ID: banner and tab prefix', async ({ page }) => {
    await page.goto(`${REDDIT}/?as=t2_abc12`);
    await expect(banner(page)).toHaveText('POSTING AS u/BrandAccount · OFFICIAL BRAND');
    await expect(page).toHaveTitle(`[u/BrandAccount] ${TITLE}`);
    await expect(banner(page)).not.toContainText('PLACEHOLDER');
  });

  test('an account switch in the same tab updates the label without a reload', async ({ page }) => {
    await page.goto(`${REDDIT}/?as=t2_abc12`);
    await expect(banner(page)).toBeVisible();
    await page.getByTestId('btn-switch-account-t2_xyz98').click();
    await expect(banner(page)).toHaveCount(0, LIVE);
    await expect(page).toHaveTitle(`[u/personal] ${TITLE}`, LIVE);
  });

  test('a storage event from another tab updates the label', async ({ page, context }) => {
    await page.goto(`${REDDIT}/?as=t2_xyz98`);
    await expect(page).toHaveTitle(`[u/personal] ${TITLE}`);

    const other = await context.newPage();
    await other.goto(`${REDDIT}/`);
    await other.getByTestId('btn-switch-account-t2_abc12').click();
    await expect(banner(page)).toHaveText('POSTING AS u/BrandAccount · OFFICIAL BRAND', LIVE);
    await expect(page).toHaveTitle(`[u/BrandAccount] ${TITLE}`, LIVE);
    await other.close();
  });

  test('no key (signed out): no banner and no prefix; an unmapped ID: the default', async ({ page }) => {
    await page.goto(`${REDDIT}/?signout=1`);
    await expect(page).toHaveTitle(TITLE);
    await page.waitForTimeout(500);
    await expect(banner(page)).toHaveCount(0);
    await expect(page).toHaveTitle(TITLE);

    await page.goto(`${REDDIT}/?as=t2_zzz00`);
    await expect(page).toHaveTitle(`[unknown account] ${TITLE}`);
    await expect(banner(page)).toHaveCount(0);
  });
});
