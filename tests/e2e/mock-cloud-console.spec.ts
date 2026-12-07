import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Self-test of the Cloud Console mock site (tests/mock-sites/cloud-console). The server
 * sets a truly HttpOnly session cookie and a readable, URL-encoded JSON identity cookie.
 * No extension indicators are checked.
 */
const DIRECT = `http://127.0.0.1:${Number(BASE_PORT) + 5}`;
const CONSOLE = `http://console.labeler.test:${BASE_PORT}`;

test.describe('Cloud Console mock site', () => {
  test('the server sets an HttpOnly session cookie that document.cookie does not show', async ({ page, context }) => {
    await page.goto(`${CONSOLE}/`);
    const cookies = await context.cookies(CONSOLE);
    const session = cookies.find((c) => c.name === 'console-session');
    const userInfo = cookies.find((c) => c.name === 'console-userInfo');
    expect(session).toBeDefined();
    expect(session!.httpOnly).toBe(true);
    expect(session!.value).toMatch(/^[0-9a-f]{32}$/);
    expect(userInfo).toBeDefined();
    expect(userInfo!.httpOnly).toBe(false);

    const documentCookie = await page.evaluate(() => document.cookie);
    expect(documentCookie).not.toContain('console-session');
    expect(documentCookie).toContain('console-userInfo=');
    await expect(page.getByTestId('cookie-dump')).not.toContainText('console-session');
  });

  test('console-userInfo is URL-encoded JSON for the default account', async ({ page }) => {
    await page.goto(`${CONSOLE}/`);
    const raw = await page.evaluate(() => /(?:^|; )console-userInfo=([^;]*)/.exec(document.cookie)?.[1] ?? '');
    expect(raw).toMatch(/^%7B%22arn%22/);
    expect(JSON.parse(decodeURIComponent(raw))).toEqual({
      arn: 'arn:aws:iam::123456789012:user/dev-admin',
      alias: 'acme-dev',
      username: 'dev-admin',
      signinType: 'PUBLIC',
    });
    await expect(page.getByTestId('account-id')).toHaveText('123456789012');
    await expect(page.getByTestId('account-alias')).toHaveText('acme-dev');
  });

  test('query parameters choose the account and role, and signout clears the identity', async ({ page }) => {
    await page.goto(`${DIRECT}/?account=999988887777&role=assumed-role`);
    await expect(page.getByTestId('account-id')).toHaveText('999988887777');
    await expect(page.getByTestId('user-info')).toContainText('arn:aws:sts::999988887777:assumed-role/Admin/dev-admin');

    // Without account/role/arn, a reload keeps the identity.
    await page.goto(`${DIRECT}/`);
    await expect(page.getByTestId('account-id')).toHaveText('999988887777');

    await page.goto(`${DIRECT}/?arn=not-an-arn`);
    await expect(page.getByTestId('user-info')).toContainText('"arn":"not-an-arn"');
    await expect(page.getByTestId('account-id')).toHaveText('-');

    await page.goto(`${DIRECT}/?signout=1`);
    await expect(page.getByTestId('user-info')).toHaveText('(none)');
    await expect(page.getByTestId('account-alias')).toHaveText('Signed out');
    expect(await page.evaluate(() => document.cookie)).not.toContain('console-userInfo');
  });

  test('buttons switch the account without a reload', async ({ page }) => {
    await page.goto(`${CONSOLE}/`);
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));

    await page.getByTestId('btn-switch-account-999988887777').click();
    await expect(page.getByTestId('account-id')).toHaveText('999988887777');
    await expect(page.getByTestId('account-alias')).toHaveText('acme-prod');

    await page.getByTestId('btn-switch-role-210987654321').click();
    await expect(page.getByTestId('user-info')).toContainText('arn:aws:sts::210987654321:assumed-role/Admin/dev-admin');

    await page.getByTestId('btn-sign-out').click();
    await expect(page.getByTestId('user-info')).toHaveText('(none)');

    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });
});
