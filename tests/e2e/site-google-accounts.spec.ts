import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * Google apps (Gmail, Drive, Docs) recipe on a realistic fixture (workspace
 * tasks/site-data/google-accounts.md, "Task: realistic test"). The rule is the documented
 * Schema v1 rule; only the trigger host is the mock host (`google.labeler.test` with
 * `includeSubdomains`, which covers mail., drive. and docs.). Fixture: tests/mock-sites/site-google.
 */
const at = (sub: string, path: string) => `http://${sub ? `${sub}.` : ''}google.labeler.test:${BASE_PORT}${path}`;
/** The 1 s live value check interval plus margin. */
const LIVE = { timeout: 3000 };
const WORK = 'dev@acme.com';
const PERSONAL = 'personal.placeholder@gmail.com';

const RULE = {
  id: 'google-work-personal',
  name: 'Google: work or personal account',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'google.labeler.test', includeSubdomains: true }],
  extractions: [
    { type: 'meta', key: 'og-profile-acct', targetVariable: 'WHO' },
    { type: 'meta', key: 'og-profile-acct', capture: { pattern: '@(.+)$', group: 1 }, targetVariable: 'DOMAIN' },
  ],
  transformations: [
    { id: 'kind', operation: 'lookup', sourceVariable: 'DOMAIN', targetVariable: 'KIND', map: { 'acme.com': 'WORK', 'gmail.com': 'PERSONAL' }, default: 'OTHER' },
  ],
  actions: [
    { type: 'corner-badge', corner: 'bottom-left', color: '#2563EB', text: 'WORK · {{$WHO}}', predicate: "$KIND == 'WORK'" },
    { type: 'corner-badge', corner: 'bottom-left', color: '#6B7280', text: 'PERSONAL · {{$WHO}}', predicate: "$KIND == 'PERSONAL'" },
    { type: 'browser-tab', mode: 'prefix', text: '[{{$KIND}}] ', predicate: "$KIND != 'OTHER'" },
  ],
};

const badge = (page: Page) => page.getByTestId('indicator-corner-badge');

async function expectNothing(page: Page, title: string) {
  await expect(page).toHaveTitle(title);
  // Let the first evaluation run before checking that nothing shows.
  await page.waitForTimeout(500);
  await expect(badge(page)).toHaveCount(0);
  await expect(page).toHaveTitle(title);
}

test.describe('Site fixture: Google accounts', () => {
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

  test('Gmail, work domain: work badge and [WORK] prefix; the prefix survives unread and folder rewrites', async ({ page }) => {
    await page.goto(at('mail', `/mail/u/0/?as=${WORK}#inbox`));
    await expect(badge(page)).toHaveText(`WORK · ${WORK}`);
    await expect(page).toHaveTitle(`[WORK] Inbox (3) - ${WORK} - Gmail`);

    await page.getByTestId('btn-unread-5').click();
    await expect(page).toHaveTitle(`[WORK] Inbox (5) - ${WORK} - Gmail`);
    await page.getByTestId('btn-label-work').click();
    await expect(page).toHaveTitle(`[WORK] work (5) - ${WORK} - Gmail`);
    await expect(badge(page)).toHaveText(`WORK · ${WORK}`);
  });

  test('Drive and Docs, personal domain: personal badge and [PERSONAL] prefix', async ({ page }) => {
    await page.goto(at('drive', `/drive/u/0/my-drive?as=${PERSONAL}`));
    await expect(badge(page)).toHaveText(`PERSONAL · ${PERSONAL}`);
    await expect(page).toHaveTitle('[PERSONAL] My Drive - Google Drive');

    await page.goto(at('docs', `/document/u/0/?as=${WORK}`));
    await expect(badge(page)).toHaveText(`WORK · ${WORK}`);
    await expect(page).toHaveTitle('[WORK] Google Docs');
  });

  test('no tag, an unmapped domain and the public apex page show nothing', async ({ page }) => {
    await page.goto(at('mail', '/mail/u/0/?as=none#inbox'));
    await expectNothing(page, 'Inbox (3) - Gmail');

    await page.goto(at('drive', '/drive/u/0/my-drive?as=dev@example.com'));
    await expectNothing(page, 'My Drive - Google Drive');

    await page.goto(at('', '/'));
    await expectNothing(page, 'Google');
  });

  test('the tag changing at runtime (account switch) updates the badge without a reload', async ({ page }) => {
    await page.goto(at('mail', `/mail/u/0/?as=${WORK}#inbox`));
    await expect(badge(page)).toHaveText(`WORK · ${WORK}`);
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));

    await page.getByTestId('btn-switch-account-personal').click();
    await expect(badge(page)).toHaveText(`PERSONAL · ${PERSONAL}`, LIVE);
    await expect(page).toHaveTitle(`[PERSONAL] Inbox (3) - ${PERSONAL} - Gmail`, LIVE);

    await page.getByTestId('btn-sign-out').click();
    await expect(badge(page)).toHaveCount(0, LIVE);
    await expect(page).toHaveTitle('Inbox (3) - Gmail', LIVE);

    await page.getByTestId('btn-switch-account-work').click();
    await expect(badge(page)).toHaveText(`WORK · ${WORK}`, LIVE);
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });
});
