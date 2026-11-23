import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Worked example: lower environments use a subdomain, production uses the apex domain
 * (specs/03-transform/lookup-table/spec.md rule 6, specs/04-action/predicates/spec.md rule 5,
 * specs/01-trigger/domain-match/subdomains/spec.md includeApex). Every host has a port.
 */
const config = {
  id: 'subdomain-environments',
  name: 'labeler.test environments',
  triggers: [{ type: 'domain', pattern: '*.labeler.test', matchType: 'subdomain', includeApex: true }],
  extractions: [{ type: 'domain', sourceVariable: 'SUBDOMAIN_1', targetVariable: 'ENV_CODE' }],
  transformations: [
    {
      id: 't1',
      operation: 'lookup',
      sourceVariable: 'ENV_CODE',
      targetVariable: 'ENV',
      map: { dev: 'DEV', qa: 'QA', staging: 'STAGING' },
      default: 'PROD',
    },
  ],
  actions: [
    { type: 'banner', position: 'top', color: '#2E7D32', content: '{{$ENV}} environment', predicate: "$ENV != 'PROD'" },
    { type: 'page_border', color: '#B71C1C', width: '6px', predicate: "$ENV == 'PROD'" },
  ],
};

const cases: Array<{ host: string; indicator: 'banner' | 'border' }> = [
  { host: 'dev.labeler.test', indicator: 'banner' },
  { host: 'labeler.test', indicator: 'border' },
  { host: 'www.labeler.test', indicator: 'border' },
  { host: 'admin.labeler.test', indicator: 'border' },
];

test.describe('Worked example: subdomain environments', () => {
  test(`an IP host (127.0.0.1:${BASE_PORT}) shows no indicator`, async ({ page, seedConfigurations }) => {
    await seedConfigurations([config]);
    await page.goto(`http://127.0.0.1:${BASE_PORT}/`);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('[data-testid="indicator-banner-top"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="indicator-border"]')).toHaveCount(0);
  });

  for (const { host, indicator } of cases) {
    test(`${host}:${BASE_PORT} shows only the ${indicator}`, async ({ page, seedConfigurations }) => {
      await seedConfigurations([config]);
      await page.goto(`http://${host}:${BASE_PORT}/`);
      await expect(page.locator('h1')).toBeVisible();

      const banner = page.locator('[data-testid="indicator-banner-top"]');
      const border = page.locator('[data-testid="indicator-border"]');
      if (indicator === 'banner') {
        await expect(banner).toContainText('DEV environment');
        await expect(border).toHaveCount(0);
      } else {
        await expect(border).toBeVisible();
        await expect(banner).toHaveCount(0);
      }
    });
  }
});
