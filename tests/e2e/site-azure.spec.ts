import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * Azure portal recipe on a realistic fixture (workspace tasks/site-data/azure.md, "Task:
 * realistic test"). The rule is the documented Schema v1 rule; only the trigger host is the
 * mock host. Fixture: tests/mock-sites/site-azure (hash-only navigation, fixed top bar).
 */
const AZURE = `http://azure.labeler.test:${BASE_PORT}/`;
const PROD_HASH = '#@contoso.onmicrosoft.com/resource/subscriptions/00000000-0000-0000-0000-000000000001/overview';
/** The 1 s live value check interval plus margin. */
const LIVE = { timeout: 3000 };

const RULE = {
  id: 'azure-tenant-subscription',
  name: 'Azure: tenant and subscription',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'azure.labeler.test' }],
  extractions: [
    { type: 'url', part: 'hash', capture: { pattern: '^#@([^./]+)', group: 1 }, targetVariable: 'TENANT' },
    { type: 'url', part: 'hash', capture: { pattern: '/subscriptions/([0-9a-fA-F-]{36})', group: 1 }, targetVariable: 'SUB' },
  ],
  transformations: [
    { id: 'env', operation: 'lookup', sourceVariable: 'SUB', targetVariable: 'ENV', map: { '00000000-0000-0000-0000-000000000001': 'PRODUCTION', '00000000-0000-0000-0000-000000000002': 'STAGING' }, default: 'OTHER' },
  ],
  actions: [
    { type: 'banner', position: 'top', positionMode: 'push-content', color: '#E02424', textColor: '#FFFFFF', text: 'AZURE PRODUCTION · {{$TENANT}}', predicate: "$ENV == 'PRODUCTION'" },
    { type: 'corner-badge', corner: 'bottom-right', color: '#2563EB', text: '{{$TENANT}} · {{$ENV}}', predicate: 'defined $TENANT and defined $SUB' },
  ],
};

const banner = (page: Page) => page.getByTestId('indicator-banner-top');
const badge = (page: Page) => page.getByTestId('indicator-corner-badge');

async function expectNothing(page: Page) {
  await expect(banner(page)).toHaveCount(0, LIVE);
  await expect(badge(page)).toHaveCount(0, LIVE);
}

test.describe('Site fixture: Azure portal', () => {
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

  test('a production resource page: tenant and subscription → banner and badge', async ({ page }) => {
    await page.goto(`${AZURE}${PROD_HASH}`);
    await expect(page).toHaveTitle('Contoso Production - Microsoft Azure');
    await expect(banner(page)).toHaveText('AZURE PRODUCTION · contoso');
    await expect(badge(page)).toHaveText('contoso · PRODUCTION');
  });

  test('hashchange to #home and to a menu blade clears both values; back to a resource restores them', async ({ page }) => {
    await page.goto(`${AZURE}${PROD_HASH}`);
    await expect(banner(page)).toBeVisible();
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));

    await page.getByTestId('link-home').click();
    await expect(page.getByTestId('azure-blade')).toHaveText('Home');
    await expectNothing(page);

    await page.getByTestId('link-subscriptions').click();
    await expect(page.getByTestId('azure-blade')).toHaveText('Subscriptions');
    await expectNothing(page);

    await page.getByTestId('link-rg-production').click();
    await expect(page.getByTestId('azure-blade')).toHaveText('rg-payments');
    await expect(banner(page)).toHaveText('AZURE PRODUCTION · contoso', LIVE);
    await expect(badge(page)).toHaveText('contoso · PRODUCTION', LIVE);
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test('a second tenant and subscription update the label without a reload', async ({ page }) => {
    await page.goto(`${AZURE}${PROD_HASH}`);
    await expect(banner(page)).toBeVisible();

    await page.getByTestId('link-sub-staging').click();
    await expect(badge(page)).toHaveText('fabrikam · STAGING', LIVE);
    await expect(banner(page)).toHaveCount(0, LIVE);

    await page.evaluate(() => {
      location.hash = '#@contoso.onmicrosoft.com/resource/subscriptions/11111111-2222-3333-4444-555555555555/overview';
    });
    await expect(badge(page)).toHaveText('contoso · OTHER', LIVE);
  });

  test('layout: the push-content banner sits above the fixed top bar', async ({ page }) => {
    await page.goto(`${AZURE}${PROD_HASH}`);
    await expect(banner(page)).toBeVisible();
    const b = (await banner(page).boundingBox())!;
    const bottom = b.y + b.height;
    await expect.poll(async () => (await page.getByTestId('azure-topbar').boundingBox())!.y).toBeGreaterThanOrEqual(bottom - 0.5);
    expect((await page.getByTestId('azure-search').boundingBox())!.y).toBeGreaterThanOrEqual(bottom - 0.5);
    expect((await page.getByTestId('azure-account').boundingBox())!.y).toBeGreaterThanOrEqual(bottom - 0.5);
    // The search box still takes input.
    await page.getByTestId('azure-search').fill('resource groups');
    await expect(page.getByTestId('azure-search')).toHaveValue('resource groups');
  });
});
