import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * Google Cloud console recipe on a realistic fixture (workspace tasks/site-data/gcp.md, "Task:
 * realistic test"). The rule is the documented Schema v1 rule; only the trigger host is the
 * mock host. Fixture: tests/mock-sites/site-gcp.
 */
const GCP = `http://gcp.labeler.test:${BASE_PORT}`;
/** The 1 s live value check interval plus margin. */
const LIVE = { timeout: 3000 };

const RULE = {
  id: 'gcp-project-account',
  name: 'GCP: project and account',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'gcp.labeler.test' }],
  extractions: [
    { type: 'query', key: 'project', targetVariable: 'PROJECT' },
    { type: 'title', capture: { pattern: '^.+? – (.+?) – Google Cloud console$', group: 1 }, targetVariable: 'PROJECT_NAME' },
    { type: 'meta', key: 'og-profile-acct', targetVariable: 'WHO' },
    { type: 'meta', key: 'og-profile-acct', capture: { pattern: '@(.+)$', group: 1 }, targetVariable: 'DOMAIN' },
  ],
  transformations: [
    { id: 'env', operation: 'lookup', sourceVariable: 'PROJECT', targetVariable: 'ENV', map: { 'acme-payments-prod': 'PRODUCTION', 'acme-payments-staging': 'STAGING' }, default: 'OTHER' },
    { id: 'shown', operation: 'coalesce', sourceVariable: 'PROJECT_NAME', targetVariable: 'SHOWN', others: ['PROJECT'], skipEmpty: true },
  ],
  actions: [
    { type: 'banner', position: 'top', color: '#E02424', textColor: '#FFFFFF', text: 'GCP PRODUCTION · {{$SHOWN}} · {{$WHO}}', predicate: "$ENV == 'PRODUCTION'" },
    { type: 'corner-badge', corner: 'bottom-right', color: '#2563EB', text: '{{$SHOWN}} · {{$DOMAIN}}', predicate: "$ENV != 'PRODUCTION' and defined $PROJECT" },
    { type: 'browser-tab', mode: 'prefix', text: '[{{$PROJECT}}] ', predicate: 'defined $PROJECT' },
  ],
};

const banner = (page: Page) => page.getByTestId('indicator-banner-top');
const badge = (page: Page) => page.getByTestId('indicator-corner-badge');

test.describe('Site fixture: Google Cloud console', () => {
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

  test('production project: banner with project name and account; tab prefix with the ID', async ({ page }) => {
    await page.goto(`${GCP}/home/dashboard?project=acme-payments-prod`);
    await expect(banner(page)).toHaveText('GCP PRODUCTION · Payments Prod · dev@example.com');
    await expect(page).toHaveTitle('[acme-payments-prod] Dashboard – Payments Prod – Google Cloud console');
    await expect(badge(page)).toHaveCount(0);
  });

  test('staging project: badge with the domain from the email pattern; no banner', async ({ page }) => {
    await page.goto(`${GCP}/iam-admin/iam?project=acme-payments-staging`);
    // The title extraction reads the page's own title, not Labeler's prefixed one.
    await expect(badge(page)).toHaveText('Payments Staging · example.com');
    await expect(page).toHaveTitle('[acme-payments-staging] IAM & Admin – Payments Staging – Google Cloud console');
    await expect(banner(page)).toHaveCount(0);
  });

  test('the console adds ?project= back on a project page', async ({ page }) => {
    await page.goto(`${GCP}/home/dashboard`);
    await expect(page).toHaveURL(/\?project=acme-payments-prod$/);
    await expect(banner(page)).toHaveText('GCP PRODUCTION · Payments Prod · dev@example.com');
  });

  test('a pushState project switch updates the label without a reload', async ({ page }) => {
    await page.goto(`${GCP}/home/dashboard?project=acme-payments-prod`);
    await expect(banner(page)).toBeVisible();
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));

    await page.getByTestId('btn-project-acme-payments-staging').click();
    await expect(page).toHaveURL(/\?project=acme-payments-staging$/);
    await expect(badge(page)).toHaveText('Payments Staging · example.com', LIVE);
    await expect(banner(page)).toHaveCount(0);
    await expect(page).toHaveTitle('[acme-payments-staging] Dashboard – Payments Staging – Google Cloud console', LIVE);

    await page.getByTestId('btn-project-sandbox-project-123456').click();
    await expect(badge(page)).toHaveText('Sandbox Project · example.com', LIVE);

    await page.getByTestId('btn-project-acme-payments-prod').click();
    await expect(banner(page)).toHaveText('GCP PRODUCTION · Payments Prod · dev@example.com', LIVE);
    await expect(badge(page)).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test('no project parameter: no banner, no badge, no tab prefix', async ({ page }) => {
    await page.goto(`${GCP}/billing`);
    await expect(page).toHaveTitle('Billing – Google Cloud console');
    // Let the first evaluation run before checking that nothing shows.
    await page.waitForTimeout(500);
    await expect(banner(page)).toHaveCount(0);
    await expect(badge(page)).toHaveCount(0);
    await expect(page).toHaveTitle('Billing – Google Cloud console');

    // Client-side navigation from a project page to a page without a project removes the label.
    await page.getByTestId('nav-dashboard').click();
    await expect(banner(page)).toBeVisible();
    await page.getByTestId('nav-billing').click();
    await expect(banner(page)).toHaveCount(0, LIVE);
    await expect(page).toHaveTitle('Billing – Google Cloud console', LIVE);
  });
});
