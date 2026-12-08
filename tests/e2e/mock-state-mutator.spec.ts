import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Ticket 02 validation steps 2 to 4: the State Mutator mock site seeds web storage and
 * cookies from the URL and changes them with buttons. No extension indicators are checked.
 */
const DIRECT = `http://127.0.0.1:${Number(BASE_PORT) + 3}`;

test.describe('State Mutator mock site', () => {
  test('step 2: seeds localStorage, sessionStorage and a cookie from the URL', async ({ page }) => {
    await page.goto(
      `${DIRECT}/?clear=1&local.active_workspace=ws-dev-01&session.active_role=viewer&cookie.account_type=sandbox`,
    );
    await expect(page.getByTestId('seed-status')).toHaveText('applied');
    await expect(page.getByTestId('local-dump')).toContainText('"active_workspace": "ws-dev-01"');
    await expect(page.getByTestId('session-dump')).toContainText('"active_role": "viewer"');
    await expect(page.getByTestId('cookie-dump')).toContainText('account_type=sandbox');
  });

  test('step 3: delay applies the seed values later', async ({ page }) => {
    await page.goto(`${DIRECT}/?clear=1&delay=2000&local.tenant=acme`);
    await expect(page.getByTestId('seed-status')).toHaveText('pending');
    await expect(page.getByTestId('local-dump')).not.toContainText('tenant');
    expect(await page.evaluate(() => localStorage.getItem('tenant'))).toBeNull();
    await expect(page.getByTestId('seed-status')).toHaveText('applied', { timeout: 5000 });
    await expect(page.getByTestId('local-dump')).toContainText('"tenant": "acme"');
  });

  test('seeds meta elements in the head and the body, and the buttons change them', async ({ page }) => {
    await page.goto(
      `${DIRECT}/?clear=1&meta.user-login=octocat&metaprop.og:site_name=Acme&metanocontent.empty=1&bodymeta.user-login=intruder`,
    );
    await expect(page.getByTestId('seed-status')).toHaveText('applied');
    const dump = page.getByTestId('meta-dump');
    await expect(dump).toContainText('head name=user-login "octocat"');
    await expect(dump).toContainText('head property=og:site_name "Acme"');
    await expect(dump).toContainText('head name=empty (no content)');
    await expect(dump).toContainText('body name=user-login "intruder"');

    await page.getByTestId('btn-set-meta-user-hubot').click();
    await expect(dump).toContainText('head name=user-login "hubot"');
    await page.getByTestId('btn-replace-head-signed-out').click();
    await expect(dump).toContainText('head name=user-login ""');
    await page.getByTestId('btn-remove-meta-user').click();
    await expect(dump).not.toContainText('head name=user-login');
    await expect(dump).toContainText('body name=user-login "intruder"');
  });

  test('step 4: each new button changes the matching dump', async ({ page }) => {
    await page.goto(`${DIRECT}/?clear=1`);
    const local = page.getByTestId('local-dump');
    const session = page.getByTestId('session-dump');

    await page.getByTestId('btn-set-session-role-admin').click();
    await expect(session).toContainText('"active_role": "super-admin"');
    await page.getByTestId('btn-set-session-role-viewer').click();
    await expect(session).toContainText('"active_role": "viewer"');
    await page.getByTestId('btn-clear-session').click();
    await expect(session).toHaveText('{}');

    await page.getByTestId('btn-set-local-json').click();
    await expect(local).toContainText('enterprise-sandbox');
    await page.getByTestId('btn-set-local-json-broken').click();
    await expect(local).toContainText('not-json-{');

    await page.getByTestId('btn-set-local-prod').click();
    await expect(local).toContainText('"active_workspace": "ws-prod-99"');
    await page.getByTestId('btn-remove-local-workspace').click();
    await expect(local).not.toContainText('active_workspace');

    await page.getByTestId('btn-set-cookie-enterprise').click();
    await expect(page.getByTestId('cookie-dump')).toContainText('account_type=enterprise');
    await page.getByTestId('btn-clear-cookie').click();
    await expect(page.getByTestId('cookie-dump')).not.toContainText('account_type');
  });
});
