import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Cookie extraction on a cloud console (specs/02-extract/cookies/spec.md): the console keeps
 * the signed-in identity in a readable cookie whose value is URL-encoded JSON, next to an
 * HttpOnly session cookie that the page (and so the extension) cannot read.
 * Mock site: tests/mock-sites/cloud-console (query parameters in tests/server/mock-server.ts).
 */
const CONSOLE = `http://console.labeler.test:${BASE_PORT}`;
/** The 1 s live value check interval plus margin. */
const LIVE = { timeout: 3000 };
const ACCOUNT_PATTERN = '^arn:aws[\\w-]*:[^:]*::(\\d{12}):';

const ACCOUNT_ID = {
  type: 'cookie',
  key: 'console-userInfo',
  jsonPath: 'arn',
  capture: { pattern: ACCOUNT_PATTERN },
  defaultValue: 'unknown',
  targetVariable: 'ACCOUNT_ID',
};

const ENV_LOOKUP = {
  id: 't-env',
  operation: 'lookup',
  sourceVariable: 'ACCOUNT_ID',
  targetVariable: 'ENV',
  map: { '123456789012': 'dev', '999988887777': 'prod' },
  default: 'other',
};

function configuration(extractions: unknown[], text: string, transformations: unknown[] = []) {
  return {
    id: 'cloud-console',
    name: 'Cloud console account',
    enabled: true,
    triggers: [{ type: 'host', pattern: 'console.labeler.test' }],
    extractions,
    transformations,
    actions: [{ type: 'banner', position: 'top', text }],
  };
}

const accountConfig = () => configuration([ACCOUNT_ID], 'Account {{$ACCOUNT_ID}} ({{$ENV}})', [ENV_LOOKUP]);

test.describe('Cookie extraction on a cloud console', () => {
  let pageErrors: Error[];

  test.beforeEach(async ({ page }) => {
    pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e));
  });

  test.afterEach(() => {
    // A test that the fixture skips (Edge not installed) never ran beforeEach.
    if (test.info().status === 'skipped') return;
    expect(pageErrors).toEqual([]);
  });

  const cases = [
    { account: '123456789012', role: 'user', env: 'dev' },
    { account: '123456789012', role: 'assumed-role', env: 'dev' },
    { account: '999988887777', role: 'user', env: 'prod' },
    { account: '999988887777', role: 'assumed-role', env: 'prod' },
    { account: '210987654321', role: 'assumed-role', env: 'other' },
  ];
  for (const { account, role, env } of cases) {
    test(`account ID from the JSON identity cookie: ${account} (${role}) -> ${env}`, async ({ page, seedConfigurations }) => {
      await seedConfigurations([accountConfig()]);
      await page.goto(`${CONSOLE}/?account=${account}&role=${role}`);
      await expect(page.getByTestId('account-id')).toHaveText(account);
      await expect(page.getByTestId('indicator-banner-top')).toHaveText(`Account ${account} (${env})`);
    });
  }

  test('live value: a client-side account switch updates the banner without a reload', async ({ page, seedConfigurations }) => {
    await seedConfigurations([accountConfig()]);
    const banner = page.getByTestId('indicator-banner-top');
    await page.goto(`${CONSOLE}/?account=999988887777`);
    await expect(banner).toHaveText('Account 999988887777 (prod)');
    const url = page.url();
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));

    await page.getByTestId('btn-switch-account-123456789012').click();
    await expect(banner).toHaveText('Account 123456789012 (dev)', LIVE);

    await page.getByTestId('btn-switch-role-210987654321').click();
    await expect(banner).toHaveText('Account 210987654321 (other)', LIVE);

    await page.getByTestId('btn-sign-out').click();
    await expect(banner).toHaveText('Account unknown (other)', LIVE);

    expect(page.url()).toBe(url);
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test('an HttpOnly cookie is never read: the fallback shows', async ({ page, context, seedConfigurations }) => {
    await seedConfigurations([
      configuration(
        [{ type: 'cookie', key: 'console-session', defaultValue: 'hidden', targetVariable: 'SESSION' }],
        'Session {{$SESSION}}',
      ),
    ]);
    await page.goto(`${CONSOLE}/`);
    // The cookie exists in the browser, but only as HttpOnly.
    const session = (await context.cookies(CONSOLE)).find((c) => c.name === 'console-session');
    expect(session?.httpOnly).toBe(true);
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('Session hidden');
  });

  test('a signed-out (missing) cookie gives the fallback', async ({ page, seedConfigurations }) => {
    await seedConfigurations([accountConfig()]);
    await page.goto(`${CONSOLE}/?signout=1`);
    await expect(page.getByTestId('account-alias')).toHaveText('Signed out');
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('Account unknown (other)');
  });

  test('a value that the pattern does not match gives the fallback', async ({ page, seedConfigurations }) => {
    await seedConfigurations([accountConfig()]);
    await page.goto(`${CONSOLE}/?arn=not-an-arn`);
    await expect(page.getByTestId('user-info')).toContainText('not-an-arn');
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('Account unknown (other)');
  });

  test('an invalid pattern gives the fallback and does not break the page', async ({ page, seedConfigurations }) => {
    await seedConfigurations(
      [configuration([{ ...ACCOUNT_ID, capture: { pattern: '(' } }], 'Account {{$ACCOUNT_ID}}')],
      { allowSemanticErrors: true }
    );
    await page.goto(`${CONSOLE}/?account=999988887777`);
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('Account unknown');
    // The page still works.
    await expect(page.getByTestId('account-id')).toHaveText('999988887777');
    await page.getByTestId('btn-switch-account-123456789012').click();
    await expect(page.getByTestId('account-id')).toHaveText('123456789012');
  });

  test('key-scoped read: the extension does not change the page cookies', async ({ page, context, seedConfigurations }) => {
    // The content script runs in an isolated world, so this test cannot spy on its reads:
    // src/engine/context/key-scoped-read.test.ts proves which keys are read. This test
    // proves that the cookies on the page do not change.
    await seedConfigurations([accountConfig()]);
    await page.goto(`${CONSOLE}/?account=999988887777`);
    await page.evaluate(() => {
      document.cookie = 'console-other=secret; path=/; SameSite=Lax';
    });
    const before = await page.evaluate(() => document.cookie);
    const jarBefore = await context.cookies(CONSOLE);
    await expect(page.getByTestId('indicator-banner-top')).toHaveText('Account 999988887777 (prod)');
    // Let at least one live value check run.
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => document.cookie)).toBe(before);
    expect(await context.cookies(CONSOLE)).toEqual(jarBefore);
  });
});
