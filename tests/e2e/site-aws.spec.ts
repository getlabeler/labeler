import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * AWS console recipe on the cloud console mock (workspace tasks/site-data/aws.md, "Task:
 * realistic test"). The server renders the real console's head meta with placeholder values:
 * `awsc-session-data` (compact JSON, real key order), `awsc-mezz-region`, `awsc-mezz-service`,
 * and the decoys `tb-data` (CSRF token) and `tbt-data`. See awsRender in
 * tests/server/site-fixtures.ts. The rule is the documented Schema v1 rule; only the trigger
 * host is the mock host (`includeSubdomains` stays, so regional hosts match).
 */
const PORT = BASE_PORT;
const consoleUrl = (path: string, host = 'console.labeler.test') => `http://${host}:${PORT}${path}`;
/** The 1 s live value check interval plus margin. */
const LIVE = { timeout: 3000 };

const RULE = {
  id: 'aws-account-region',
  name: 'AWS: account and region',
  enabled: true,
  triggers: [{ type: 'host', pattern: 'console.labeler.test', includeSubdomains: true }],
  extractions: [
    { type: 'meta', key: 'awsc-session-data', jsonPath: 'accountId', targetVariable: 'ACCOUNT_ID' },
    { type: 'meta', key: 'awsc-session-data', jsonPath: 'displayName', targetVariable: 'WHO' },
    { type: 'meta', key: 'awsc-mezz-region', targetVariable: 'REGION' },
  ],
  transformations: [
    {
      id: 'account',
      operation: 'lookup',
      sourceVariable: 'ACCOUNT_ID',
      targetVariable: 'ACCOUNT',
      map: { '111111111111': 'Payments · Production', '222222222222': 'Payments · Staging' },
      default: 'Unknown account',
    },
  ],
  actions: [
    { type: 'banner', position: 'top', color: '#E02424', textColor: '#FFFFFF', text: 'AWS {{$ACCOUNT}} · {{$REGION}} · {{$WHO}}', predicate: "$ACCOUNT == 'Payments · Production'" },
    { type: 'corner-badge', corner: 'bottom-right', color: '#2563EB', text: '{{$ACCOUNT}} · {{$REGION}}', predicate: "$ACCOUNT != 'Payments · Production'" },
    { type: 'browser-tab', mode: 'prefix', text: '[{{$ACCOUNT}}] ' },
  ],
};

const banner = (page: Page) => page.getByTestId('indicator-banner-top');
const badge = (page: Page) => page.getByTestId('indicator-corner-badge');
const metaContent = (page: Page, name: string) =>
  page.evaluate((n) => document.head.querySelector(`meta[name="${n}"]`)?.getAttribute('content') ?? null, name);

test.describe('Site fixture: AWS console', () => {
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

  test('the fixture renders the real meta shapes: compact JSON in the real key order, decoys', async ({ page }) => {
    await page.goto(consoleUrl('/console/home?account=111111111111'));
    const raw = await metaContent(page, 'awsc-session-data');
    expect(raw).not.toMatch(/\s/);
    expect(Object.keys(JSON.parse(raw!))).toEqual([
      'infrastructureRegion',
      'accountId',
      'sessionARN',
      'sessionId',
      'identityToken',
      'prismModeEnabled',
      'dualstackEnabledDomain',
      'displayName',
      'accountAlias',
    ]);
    expect(JSON.parse(raw!).accountId).toBe('111111111111');
    expect(await metaContent(page, 'awsc-mezz-region')).toBe('us-east-1');
    expect(await metaContent(page, 'awsc-mezz-service')).toBe('home');
    expect(await metaContent(page, 'tb-data')).toContain('csrfToken');
    await expect(page).toHaveTitle(/Console Home \| Console Home \| us-east-1$/);
  });

  test('production account: banner with account, region and user name; no badge', async ({ page }) => {
    await page.goto(consoleUrl('/console/home?account=111111111111'));
    await expect(banner(page)).toHaveText('AWS Payments · Production · us-east-1 · dev-admin');
    await expect(page).toHaveTitle('[Payments · Production] Console Home | Console Home | us-east-1');
    await expect(badge(page)).toHaveCount(0);
    // No credential or decoy value reaches the label.
    await expect(banner(page)).not.toContainText('PLACEHOLDER');
  });

  test('staging account on a regional host: badge with the region from awsc-mezz-region', async ({ page }) => {
    await page.goto(consoleUrl('/ec2/home?account=222222222222', 'eu-west-1.console.labeler.test'));
    await expect(badge(page)).toHaveText('Payments · Staging · eu-west-1');
    await expect(page).toHaveTitle('[Payments · Staging] Dashboard | EC2 | eu-west-1');
    await expect(banner(page)).toHaveCount(0);
  });

  test('global service: the title says Global, the region meta still says us-east-1', async ({ page }) => {
    await page.goto(consoleUrl('/iam/home?account=222222222222'));
    expect(await metaContent(page, 'awsc-mezz-service')).toBe('iam-console');
    await expect(page).toHaveTitle('[Payments · Staging] Dashboard | IAM | Global');
    await expect(badge(page)).toHaveText('Payments · Staging · us-east-1');
  });

  test('a region change updates the label: client-side switch and a new regional host', async ({ page }) => {
    await page.goto(consoleUrl('/ec2/home?account=111111111111'));
    await expect(banner(page)).toHaveText('AWS Payments · Production · us-east-1 · dev-admin');

    await page.getByTestId('btn-switch-region-eu-west-1').click();
    await expect(page.getByTestId('region')).toHaveText('eu-west-1');
    await expect(banner(page)).toHaveText('AWS Payments · Production · eu-west-1 · dev-admin', LIVE);
    await expect(page).toHaveTitle('[Payments · Production] Dashboard | EC2 | eu-west-1', LIVE);

    await page.goto(consoleUrl('/ec2/home?account=111111111111', 'ap-southeast-2.console.labeler.test'));
    await expect(banner(page)).toHaveText('AWS Payments · Production · ap-southeast-2 · dev-admin');
  });

  test('an unmapped account gives the lookup default and the badge', async ({ page }) => {
    await page.goto(consoleUrl('/console/home?account=123456789012'));
    await expect(badge(page)).toHaveText('Unknown account · us-east-1');
    await expect(banner(page)).toHaveCount(0);
  });

  test('missing awsc-session-data (signed out): defaults, no banner', async ({ page }) => {
    await page.goto(consoleUrl('/console/home?signout=1'));
    expect(await metaContent(page, 'awsc-session-data')).toBeNull();
    await expect(badge(page)).toHaveText('Unknown account · us-east-1');
    await expect(page).toHaveTitle('[Unknown account] Console Home | Console Home | us-east-1');
    await expect(banner(page)).toHaveCount(0);
  });

  test('JSON with extra whitespace still works with jsonPath', async ({ page }) => {
    await page.goto(consoleUrl('/console/home?account=111111111111&pretty=1'));
    expect(await metaContent(page, 'awsc-session-data')).toContain('\n  "accountId": "111111111111"');
    await expect(banner(page)).toHaveText('AWS Payments · Production · us-east-1 · dev-admin');
  });
});
