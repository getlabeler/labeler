import { test, expect, BASE_PORT } from './fixtures/extension';
import type { Page } from '@playwright/test';

/**
 * Ticket 06 validation steps 1 to 8 (specs/02-extract/live-values/spec.md). Step 9 (the pause
 * while hidden) is covered by src/content/live-values.test.ts, because Playwright cannot hide
 * a tab reliably.
 */
const STATE = `http://state.labeler.test:${BASE_PORT}`;
/** The 1 s check interval plus margin. */
const LIVE = { timeout: 3000 };

const WS = { type: 'localStorage', key: 'active_workspace', targetVariable: 'WS', defaultValue: 'none' };
const ROLE = { type: 'sessionStorage', key: 'active_role', targetVariable: 'ROLE', defaultValue: 'guest' };
const ACC = { type: 'cookie', key: 'account_type', targetVariable: 'ACC', defaultValue: 'std' };

function configuration(extractions: unknown[], actions: unknown[]) {
  return {
    id: 'live',
    name: 'Live values',
    isActive: true,
    triggers: [{ type: 'domain', pattern: 'state.labeler.test', matchType: 'exact' }],
    extractions,
    transformations: [],
    actions,
  };
}

const banner = (text: string) => ({ type: 'banner', position: 'top', text });

/** Sets a marker attribute on an indicator inside the open shadow root. */
async function mark(page: Page, testId: string): Promise<void> {
  await page.evaluate((id) => {
    const root = document.getElementById('__labeler_indicator_host__')?.shadowRoot;
    root?.querySelector(`[data-testid="${id}"]`)?.setAttribute('data-e2e-mark', '1');
  }, testId);
}

test.describe('Live values', () => {
  let pageErrors: Error[];

  test.beforeEach(async ({ page }) => {
    pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e));
  });

  // Step 8: no page errors during steps 1 to 7.
  test.afterEach(() => {
    // A test that the fixture skips (Edge not installed) never ran beforeEach.
    if (test.info().status === 'skipped') return;
    expect(pageErrors).toEqual([]);
  });

  test('steps 1-5: delayed write, button writes, removed key, other tab, no redraw without change', async ({
    page,
    context,
    seedConfigurations,
  }) => {
    await seedConfigurations([configuration([WS, ROLE, ACC], [banner('{{$WS}} / {{$ROLE}} / {{$ACC}}')])]);
    const top = page.getByTestId('indicator-banner-top');

    await test.step('1. Delayed write in the same tab', async () => {
      await page.goto(`${STATE}/?clear=1&delay=1500&local.active_workspace=ws-prod-99`);
      await page.getByTestId('btn-clear-cookie').click();
      await expect(top).toHaveText('none / guest / std');
      const url = page.url();
      await expect(page.getByTestId('seed-status')).toHaveText('applied', { timeout: 4000 });
      await expect(top).toHaveText('ws-prod-99 / guest / std', LIVE);
      expect(page.url()).toBe(url);
    });

    await test.step('2. Button writes', async () => {
      await page.getByTestId('btn-set-session-role-admin').click();
      await expect(top).toHaveText('ws-prod-99 / super-admin / std', LIVE);
      await page.getByTestId('btn-set-cookie-sandbox').click();
      await expect(top).toHaveText('ws-prod-99 / super-admin / sandbox', LIVE);
    });

    await test.step('3. Removed key', async () => {
      await page.getByTestId('btn-remove-local-workspace').click();
      await expect(top).toHaveText('none / super-admin / sandbox', LIVE);
    });

    await test.step('4. Other tab', async () => {
      const other = await context.newPage();
      await other.goto(`${STATE}/`);
      await other.getByTestId('btn-set-local-dev').click();
      await page.bringToFront();
      await expect(top).toHaveText(/^ws-dev-01 \/ /, LIVE);
      await other.close();
    });

    await test.step('5. No redraw without change', async () => {
      await mark(page, 'indicator-banner-top');
      await page.waitForTimeout(3000);
      await expect(top).toHaveAttribute('data-e2e-mark', '1');
    });
  });

  test('step 6: no pulse or flash replay on a live change', async ({ page, seedConfigurations }) => {
    await seedConfigurations([
      configuration(
        [WS],
        [
          { type: 'page_border', color: '#ff0000', width: '6px', pulse: true, pulseDuration: 3, flash: true },
          banner('WS {{$WS}}'),
        ],
      ),
    ]);
    const top = page.getByTestId('indicator-banner-top');
    const border = page.getByTestId('indicator-border');

    await page.goto(`${STATE}/?clear=1`);
    await expect(top).toHaveText('WS none');
    await expect(border).toHaveClass(/is-pulsing/);
    // The load flash takes 0.75 s.
    await expect(border).not.toHaveClass(/is-flashing/, { timeout: 3000 });
    await mark(page, 'indicator-border');

    await page.getByTestId('btn-set-local-prod').click();
    await expect(top).toHaveText('WS ws-prod-99', LIVE);
    // The same border element: the pulse continues and the flash does not start again.
    await expect(border).toHaveAttribute('data-e2e-mark', '1');
    await expect(border).not.toHaveClass(/is-flashing/);
    await expect(border).toHaveClass(/is-pulsing/);
  });

  test('step 7: a change to an unwatched key does not redraw', async ({ page, seedConfigurations }) => {
    await seedConfigurations([configuration([WS, ROLE], [banner('{{$WS}} / {{$ROLE}}')])]);
    const top = page.getByTestId('indicator-banner-top');

    await page.goto(`${STATE}/?clear=1&local.active_workspace=ws-prod-99`);
    await expect(top).toHaveText('ws-prod-99 / guest');
    await mark(page, 'indicator-banner-top');
    await page.getByTestId('btn-set-cookie-enterprise').click();
    await page.waitForTimeout(3000);
    await expect(top).toHaveAttribute('data-e2e-mark', '1');
    await expect(top).toHaveText('ws-prod-99 / guest');
  });
});
