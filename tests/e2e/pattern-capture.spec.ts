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
        isActive: true,
        triggers: [{ type: 'domain', pattern: 'spa.labeler.test', matchType: 'exact' }],
        extractions: [
          {
            type: 'url',
            pattern: '/tenants/([^/]+)/deployments/([^/?#]+)',
            captureIndex: 1,
            targetVariable: 'TENANT',
          },
          {
            type: 'url',
            pattern: '/tenants/([^/]+)/deployments/([^/?#]+)',
            captureIndex: 2,
            defaultValue: 'none',
            targetVariable: 'DEP_ID',
          },
          {
            type: 'url',
            pattern: '/tenants/([^/]+)/deployments/([^/?#]+)',
            captureIndex: 0,
            targetVariable: 'FULL',
          },
          {
            type: 'url',
            pattern: '/tenants/(?<tenant>[^/]+)/deployments/(?<dep>[^/?#]+)',
            captureName: 'dep',
            defaultValue: 'none',
            targetVariable: 'NAMED_DEP',
          },
          {
            type: 'url',
            pattern: '/tenants/([^/]+)(?:/deployments/([^/?#]+))?(?:/pods/([^/?#]+))?',
            captureIndex: 3,
            defaultValue: 'no-pod',
            targetVariable: 'POD',
          },
        ],
        transformations: [],
        actions: [
          {
            type: 'banner',
            position: 'top',
            content: 'T={{$TENANT}} D={{$DEP_ID}} N={{$NAMED_DEP}} P={{$POD}} F={{$FULL}}',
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
        isActive: true,
        triggers: [{ type: 'domain', pattern: 'state.labeler.test', matchType: 'exact' }],
        extractions: [
          {
            type: 'cookie',
            key: 'ctx',
            pattern: '^([^:]+):([^:]+)$',
            captureIndex: 2,
            defaultValue: 'no-cookie',
            targetVariable: 'CK_REGION',
          },
          {
            type: 'localStorage',
            key: 'workspace',
            pattern: '^(?<org>[^/]+)/(?<env>[^/]+)$',
            captureName: 'env',
            defaultValue: 'no-ls',
            targetVariable: 'LS_ENV',
          },
          {
            type: 'sessionStorage',
            key: 'role_tag',
            pattern: '^tier:([^:]+):([^:]+)$',
            captureIndex: 2,
            defaultValue: 'no-ss',
            targetVariable: 'SS_ROLE',
          },
          {
            type: 'meta',
            key: 'workspace',
            pattern: '^(?<org>[^/]+)/(?<cluster>[^/]+)$',
            captureName: 'cluster',
            defaultValue: 'no-meta',
            targetVariable: 'META_CLUSTER',
          },
        ],
        transformations: [],
        actions: [
          {
            type: 'banner',
            position: 'top',
            content: 'CK={{$CK_REGION}} LS={{$LS_ENV}} SS={{$SS_ROLE}} M={{$META_CLUSTER}}',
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
