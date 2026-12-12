import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Shared pattern capture end to end (specs/02-extract/spec.md rule 7,
 * specs/02-extract/url/regex-capture/spec.md):
 * verifies captureIndex (0, 1, 2, unmatched -> default) and captureName
 * across URL, cookie, localStorage, sessionStorage, and meta extractions.
 */
const SPA = `http://spa.labeler.test:${BASE_PORT}`;
const STATE = `http://state.labeler.test:${BASE_PORT}`;

function stateUrl(seed: Array<[string, string]>): string {
  const q = new URLSearchParams([['clear', '1'], ...seed]);
  return `${STATE}/?${q.toString()}`;
}

test.describe('Pattern capture: captureIndex and captureName', () => {
  let pageErrors: Error[];

  test.beforeEach(async ({ page }) => {
    pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e));
  });

  test.afterEach(() => {
    if (test.info().status === 'skipped') return;
    expect(pageErrors).toEqual([]);
  });

  test('URL regex capture extracts tenant and deployment via captureIndex and captureName', async ({
    page,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'url-capture',
        name: 'URL regex capture',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'spa.labeler.test' }],
        extractions: [
          {
            type: 'url',
            part: 'pathname',
            capture: { pattern: '/tenants/([^/]+)/deployments/([^/?#]+)', group: 1 },
            targetVariable: 'TENANT',
          },
          {
            type: 'url',
            part: 'pathname',
            capture: { pattern: '/tenants/([^/]+)/deployments/([^/?#]+)', group: 2 },
            defaultValue: 'none',
            targetVariable: 'DEP_ID',
          },
          {
            type: 'url',
            part: 'pathname',
            capture: { pattern: '/tenants/([^/]+)/deployments/([^/?#]+)', group: 0 },
            targetVariable: 'FULL',
          },
          {
            type: 'url',
            part: 'pathname',
            capture: { pattern: '/tenants/(?<tenant>[^/]+)/deployments/(?<dep>[^/?#]+)', group: 'dep' },
            defaultValue: 'none',
            targetVariable: 'NAMED_DEP',
          },
          {
            type: 'url',
            part: 'pathname',
            capture: { pattern: '/tenants/([^/]+)(?:/deployments/([^/?#]+))?(?:/pods/([^/?#]+))?', group: 3 },
            defaultValue: 'no-pod',
            targetVariable: 'POD',
          },
        ],
        transformations: [],
        actions: [
          {
            type: 'banner',
            position: 'top',
            text: 'T={{$TENANT}} D={{$DEP_ID}} N={{$NAMED_DEP}} P={{$POD}} F={{$FULL}}',
          },
        ],
      },
    ]);

    await page.goto(`${SPA}/tenants/acme-corp/deployments/dep-9821`);
    const banner = page.getByTestId('indicator-banner-top');
    await expect(banner).toHaveText(
      'T=acme-corp D=dep-9821 N=dep-9821 P=no-pod F=/tenants/acme-corp/deployments/dep-9821'
    );
  });

  test('cookie, localStorage, sessionStorage, and meta extractions honor captureIndex and captureName', async ({
    page,
    seedConfigurations,
  }) => {
    await seedConfigurations([
      {
        id: 'all-pattern-capture',
        name: 'All pattern-bearing extractions',
        enabled: true,
        triggers: [{ type: 'host', pattern: 'state.labeler.test' }],
        extractions: [
          {
            type: 'cookie',
            key: 'ctx',
            capture: { pattern: '^([^:]+):([^:]+)$', group: 2 },
            defaultValue: 'no-cookie',
            targetVariable: 'CK_REGION',
          },
          {
            type: 'local-storage',
            key: 'workspace',
            capture: { pattern: '^(?<org>[^/]+)/(?<env>[^/]+)$', group: 'env' },
            defaultValue: 'no-ls',
            targetVariable: 'LS_ENV',
          },
          {
            type: 'session-storage',
            key: 'role_tag',
            capture: { pattern: '^tier:([^:]+):([^:]+)$', group: 2 },
            defaultValue: 'no-ss',
            targetVariable: 'SS_ROLE',
          },
          {
            type: 'meta',
            key: 'workspace',
            capture: { pattern: '^(?<org>[^/]+)/(?<cluster>[^/]+)$', group: 'cluster' },
            defaultValue: 'no-meta',
            targetVariable: 'META_CLUSTER',
          },
        ],
        transformations: [],
        actions: [
          {
            type: 'banner',
            position: 'top',
            text: 'CK={{$CK_REGION}} LS={{$LS_ENV}} SS={{$SS_ROLE}} M={{$META_CLUSTER}}',
          },
        ],
      },
    ]);

    await page.goto(
      stateUrl([
        ['cookie.ctx', 'prod:us-east-1'],
        ['local.workspace', 'acme/staging'],
        ['session.role_tag', 'tier:enterprise:admin'],
        ['meta.workspace', 'acme/eu-west-2'],
      ])
    );

    await expect(page.getByTestId('indicator-banner-top')).toHaveText(
      'CK=us-east-1 LS=staging SS=admin M=eu-west-2'
    );
  });
});
