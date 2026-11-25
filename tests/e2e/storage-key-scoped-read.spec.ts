import { test, expect, BASE_PORT } from './fixtures/extension';

/**
 * Ticket 03 validation steps 4 to 6 (specs/02-extract/spec.md rule 6). The content script
 * runs in an isolated world, so this test cannot spy on its reads: unit tests in
 * src/engine/context/key-scoped-read.test.ts prove which keys are read. This test proves
 * that the values on the page did not change.
 */
const STATE = `http://state.labeler.test:${BASE_PORT}`;

function configuration(extractions: unknown[], text: string) {
  return {
    id: 'scoped',
    name: 'Scoped read',
    isActive: true,
    triggers: [{ type: 'domain', pattern: 'state.labeler.test', matchType: 'exact' }],
    extractions,
    transformations: [],
    actions: [{ type: 'banner', position: 'top', text }],
  };
}

test.describe('Key-scoped cookie and storage reads', () => {
  test('step 4-6: localStorage (type) shows the value, or the fallback when missing', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      configuration(
        [{ type: 'localStorage', key: 'active_workspace', targetVariable: 'WS', defaultValue: 'none' }],
        'WS {{$WS}}',
      ),
    ]);
    const banner = page.getByTestId('indicator-banner-top');

    await page.goto(`${STATE}/?clear=1&local.active_workspace=ws-prod-99&local.other=secret`);
    await expect(banner).toHaveText('WS ws-prod-99');

    await page.goto(`${STATE}/?clear=1`);
    await expect(banner).toHaveText('WS none');
  });

  test('step 8: sessionStorage (legacy source) and a cookie', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      configuration(
        [
          { source: 'sessionStorage', key: 'active_role', targetVariable: 'ROLE', defaultValue: 'guest' },
          { type: 'cookie', key: 'account_type', targetVariable: 'ACC', defaultValue: 'std' },
        ],
        '{{$ROLE}} / {{$ACC}}',
      ),
    ]);
    const banner = page.getByTestId('indicator-banner-top');

    await page.goto(`${STATE}/?clear=1&session.active_role=viewer&cookie.account_type=sandbox&session.other=x`);
    await expect(banner).toHaveText('viewer / sandbox');

    // A new tab has its own sessionStorage; clear the cookie through the page.
    await page.getByTestId('btn-clear-cookie').click();
    await page.goto(`${STATE}/?clear=1`);
    await expect(banner).toHaveText('guest / std');
  });
});
