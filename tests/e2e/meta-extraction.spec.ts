import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Meta tag extraction on real pages (specs/02-extract/meta-tag/spec.md §3).
 * The State Mutator seeds meta elements from the URL (`meta.`, `metaprop.`, `metanocontent.`,
 * `bodymeta.`), and its buttons change them without a reload.
 */
const STATE = `http://state.labeler.test:${BASE_PORT}`;
/** The 1 s live-values check interval plus margin. */
const LIVE = { timeout: 3000 };

function configuration(extractions: unknown[], text: string) {
  return {
    id: 'meta',
    name: 'Signed-in user',
    enabled: true,
    triggers: [{ type: 'host', pattern: 'state.labeler.test' }],
    extractions,
    transformations: [],
    actions: [{ type: 'banner', position: 'top', text }],
  };
}

const USER = { type: 'meta', key: 'user-login', defaultValue: 'signed out', targetVariable: 'user_name' };

/** Builds a State Mutator URL. Values are URL-encoded, so keys may hold any character. */
function stateUrl(seed: Array<[string, string]>): string {
  const q = new URLSearchParams([['clear', '1'], ...seed]);
  return `${STATE}/?${q.toString()}`;
}

test.describe('Meta tag extraction', () => {
  let pageErrors: Error[];

  test.beforeEach(async ({ page }) => {
    pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e));
  });

  test.afterEach(() => {
    if (test.info().status === 'skipped') return;
    expect(pageErrors).toEqual([]);
  });

  test('banner shows the signed-in user from <meta name="user-login">', async ({ page, seedConfigurations }) => {
    await seedConfigurations([configuration([USER], 'user: {{$user_name}}')]);
    await page.goto(stateUrl([['meta.user-login', 'octocat']]));
    await expect(page.getByTestId('meta-dump')).toContainText('head name=user-login "octocat"');
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('user: octocat');
  });

  test('missing, empty and content-less elements', async ({ page, seedConfigurations }) => {
    await seedConfigurations([configuration([USER], 'user: [{{$user_name}}]')]);
    const banner = page.getByTestId('indicator-banner-top');

    await test.step('No element: the default applies', async () => {
      await page.goto(stateUrl([]));
      await expect(banner).toHaveText('user: [signed out]');
    });
    await test.step('content="": an empty string, not the default', async () => {
      await page.goto(stateUrl([['meta.user-login', '']]));
      await expect(banner).toHaveText('user: []');
    });
    await test.step('No content attribute: the default applies', async () => {
      await page.goto(stateUrl([['metanocontent.user-login', '1']]));
      await expect(page.getByTestId('meta-dump')).toContainText('head name=user-login (no content)');
      await expect(banner).toHaveText('user: [signed out]');
    });
  });

  test('property elements, first match, case-sensitivity and body elements', async ({ page, seedConfigurations }) => {
    const SITE = { type: 'meta', key: 'og:site_name', attribute: 'property', defaultValue: 'none', targetVariable: 'SITE' };
    const SITE_BY_NAME = { type: 'meta', key: 'og:site_name', defaultValue: 'none', targetVariable: 'SITE_BY_NAME' };
    const TENANT = { type: 'meta', key: 'tenant', defaultValue: 'none', targetVariable: 'TENANT' };
    const UPPER = { type: 'meta', key: 'User-Login', defaultValue: 'none', targetVariable: 'UPPER' };
    await seedConfigurations([
      configuration(
        [SITE, SITE_BY_NAME, TENANT, USER, UPPER],
        '{{$SITE}} | {{$SITE_BY_NAME}} | {{$TENANT}} | {{$user_name}} | {{$UPPER}}'
      ),
    ]);
    await page.goto(
      stateUrl([
        ['metaprop.og:site_name', 'Acme Docs'],
        ['meta.tenant', 'acme'],
        ['meta.tenant', 'globex'],
        ['meta.user-login', 'octocat'],
        ['bodymeta.User-Login', 'intruder'],
      ])
    );
    await expect(page.getByTestId('seed-status')).toHaveText('applied');
    await expect(page.getByTestId('meta-dump')).toContainText('body name=User-Login "intruder"');
    // property match; name does not match a property element; first element wins;
    // exact case; a body element is ignored.
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('Acme Docs | none | acme | octocat | none');
  });

  test('the key is a literal, never a selector', async ({ page, seedConfigurations }) => {
    const tricky = 'user-login"], meta[name="csrf-token';
    await seedConfigurations([
      configuration(
        [
          { type: 'meta', key: tricky, defaultValue: 'none', targetVariable: 'A' },
          { type: 'meta', key: 'a"b\\c', defaultValue: 'none', targetVariable: 'B' },
        ],
        '{{$A}} / {{$B}}'
      ),
    ]);
    await page.goto(
      stateUrl([
        ['meta.user-login', 'octocat'],
        ['meta.csrf-token', 'secret'],
        ['meta.a"b\\c', 'quoted'],
      ])
    );
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('none / quoted');
  });

  test('pattern keeps part of the value; an invalid pattern applies the default', async ({ page, seedConfigurations }) => {
    await seedConfigurations(
      [
        configuration(
          [
            { type: 'meta', key: 'workspace', capture: { pattern: '/(.+)$' }, targetVariable: 'ENV' },
            { type: 'meta', key: 'workspace', capture: { pattern: '(' }, defaultValue: 'unknown', targetVariable: 'BAD' },
          ],
          '{{$ENV}} / {{$BAD}}'
        ),
      ],
      { allowSemanticErrors: true }
    );
    await page.goto(stateUrl([['meta.workspace', 'acme/prod-eu']]));
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('prod-eu / unknown');
  });

  test('live values: account switch, removal and head replacement without a reload', async ({
    page,
    seedConfigurations,
  }) => {
    await seedConfigurations([configuration([USER], 'user: [{{$user_name}}]')]);
    const banner = page.getByTestId('indicator-banner-top');
    await page.goto(stateUrl([['meta.user-login', 'octocat']]));
    await expect(banner).toHaveText('user: [octocat]');
    const url = page.url();

    await page.getByTestId('btn-set-meta-user-hubot').click();
    await expect(banner).toHaveText('user: [hubot]', LIVE);
    await page.getByTestId('btn-replace-head-signed-out').click();
    expect(await page.evaluate(() => (window as unknown as { __headReplaced?: boolean }).__headReplaced)).toBe(true);
    await expect(banner).toHaveText('user: []', LIVE);
    await page.getByTestId('btn-remove-meta-user').click();
    await expect(banner).toHaveText('user: [signed out]', LIVE);
    expect(page.url()).toBe(url);
  });

  test('live values: a meta element added after load', async ({ page, seedConfigurations }) => {
    await seedConfigurations([configuration([USER], 'user: {{$user_name}}')]);
    const banner = page.getByTestId('indicator-banner-top');
    await page.goto(`${stateUrl([['meta.user-login', 'late-user']])}&delay=1500`);
    await expect(banner).toHaveText('user: signed out');
    await expect(page.getByTestId('seed-status')).toHaveText('applied', { timeout: 4000 });
    await expect(banner).toHaveText('user: late-user', LIVE);
  });

  test('key-scoped: no log message contains a meta value', async ({ page, seedConfigurations }) => {
    const messages: string[] = [];
    page.on('console', (m) => messages.push(m.text()));
    await seedConfigurations(
      [
        configuration(
          [
            { type: 'meta', key: 'csrf-token', capture: { pattern: '(' }, defaultValue: 'x', targetVariable: 'T' },
            USER,
          ],
          'user: {{$user_name}}'
        ),
      ],
      { allowSemanticErrors: true }
    );
    await page.goto(stateUrl([['meta.csrf-token', 'S3CR3T-CSRF-VALUE'], ['meta.user-login', 'octocat']]));
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('user: octocat');
    // The listener must see the content script's own warning, or the next check proves nothing.
    expect(messages.join('\n')).toContain('rejected pattern for "T"');
    expect(messages.join('\n')).not.toContain('S3CR3T-CSRF-VALUE');
  });
});
